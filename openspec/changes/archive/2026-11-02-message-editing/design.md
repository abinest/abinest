# Design

## Context

See proposal.md — Why. The `MessagesService` create transaction writes the sequence + `Message` + `MessageMention`; after commit, `emitMessageCreated` and `room.unread.updated`, then `MentionNotifier.messageMentioned`. `messageSchema` and `toMessage` do not carry `editedAt`. There is no PATCH in the controller. The realtime union has only `message.created`. `useRealtimeRooms` counts the remaining events as create and writes `prependConfirmedMessage`; today `message.updated` would add a second copy. The compact composer `MessageComposer` sends to the outbox; the thread root form is at the top of `ThreadList`, the reply form is inside `ThreadCard`. `updatedAt` also changes when the root's `lastActivityAt` is updated on an announcement reply; a separate field is needed for "edited".

## Goals / Non-Goals

**Goals:**

- `PATCH /messages/:id` + nullable `editedAt` + the mention index diff + `message.updated`.
- In the panel, a hover pencil, a composer edit mode, "edited" on the row, and an in-place replace by id in the cache.

**Non-Goals:**

- Message deletion, version history, ETag, a touch / keyboard-focused pencil, edit entering the outbox, `lastActivityAt` / unread side effects.

## Decisions

### editedAt, not updatedAt

Prisma `Message.editedAt DateTime?`. Written only when `title` or `body` actually changes after trim. `updatedAt` stays `@updatedAt`.

Alternative: `updatedAt != createdAt` — writing the root `lastActivityAt` pollutes `updatedAt`; rejected.

The schema and migration rules are in the delta spec. Implementation: `pnpm --filter @abinest/api db:create-migration -- --name message-edited-at`. No backfill; existing rows are null.

### PATCH /messages/:id

The same resource as `GET /messages/:id`. There is no `parentId` in the body.

- Chat / private / group / announcement reply: `createChatMessageSchema` (`body` 1–4000).
- Announcement root: `createAnnouncementRootSchema` (`title`, optional `body`).

`MessagesService.update`: `findUnique` → if missing, `MESSAGE_NOT_FOUND` → `loadVisibleRoom` → if `archivedAt`, `ROOM_ARCHIVED` → if `authorId !== caller`, `MESSAGE_NOT_FOUND` (no new authorization code). The fields are validated by kind the same way as create.

No-op: if trim(`title`)+trim(`body`) equals the stored values, no transaction is written, mention is not touched, no event, and the current `toMessage` is returned.

Two concurrent PATCHes are last-write-wins; there is no version column.

```mermaid
sequenceDiagram
  participant Panel
  participant API as MessagesService
  participant DB
  participant RT as RealtimePublisher
  participant Notify as MentionNotifier

  Panel->>API: PATCH /messages/:id
  API->>DB: load message plus room
  alt not author or hidden or archived or invalid
    API-->>Panel: 404 or 409 or 422
  else title and body unchanged
    API-->>Panel: current message
  else content change
    API->>API: parse mentions
    alt MENTION_INVALID
      API-->>Panel: 422
    else valid
      API->>DB: tx update body title editedAt replace MessageMention
      API->>RT: emitMessageUpdated
      API->>Notify: fan-out only added targets
      API-->>Panel: message with editedAt
    end
  end
```

### Mention replace and diff notification

Inside the transaction the old `MessageMention` rows are read, `buildMentionRows` is applied to the new body, then `deleteMany` + `createMany`. Rollback leaves the old index.

Fan-out: the existing `MentionNotifier.resolveTargets` is called for the old rows and the new rows. Notification only for `newTargets \ oldTargets`. When `@everyone` is added, the new people in the expansion are taken. The `Notification` row of a person who dropped out is not deleted.

If `NOTIFICATION_ENABLED` is false, the index is still written.

### message.updated, not prepend

Contracts:

```
{ type: "message.updated", roomId, message }
```

`message` is the full `messageSchema` (including `editedAt`). There is no `threadId` / `threadLastActivityAt`; the thread order does not move. `RealtimePublisher.emitMessageUpdated` writes to the room channel. No unread emit.

`useRealtimeRooms` branches on `type`. `message.updated` uses `replaceConfirmedMessage` to replace the row matching the id in these caches: `rooms.messages`, `messages.older`, `messages.newer`, `messages.detail`, `messages.replies`. If absent, a no-op (the row is not on screen). `message.created` does not fall into the prepend path.

Reconnect also invalidates the `["messages"]` prefix next to `rooms.messages(roomId)`; around / detail / replies get a missed edit over HTTP.

The HTTP PATCH response and the later event with the same id: a single copy.

A `message.updated` arriving while editing is open (from another tab) updates the row and does not overwrite the composer draft.

### Panel edit mode

The author id is `auth.me`. The pencil is Lucide, on the right edge on row hover, with a locale `aria-label`. It is absent on an outbox / in-flight row and in a `readOnly` (archived) room.

Chat: the bottom `MessageComposer` of `MessageStream` with `mode=edit`. Announcement: the inner composer of `ThreadCard` (title+body on the root, body on a reply). The new-root form at the top of `ThreadList` is not edit.

One target at a time. The new message draft is set aside; cancel and a successful save put it back. Save is a `useMutation`, the control is busy, the error is an `NText` in the composer, no `useMessage().success`. Outbox `enqueue` is not called.

Room change / sign-out / reload drops edit mode; there is no `beforeunload`.

```mermaid
stateDiagram-v2
  [*] --> Compose: room open
  Compose --> Edit: pencil on own confirmed row
  Edit --> Compose: cancel
  Edit --> Saving: submit valid patch
  Saving --> Edit: 4xx or network
  Saving --> Compose: 200
  Edit --> Compose: leave room or sign out
```

```mermaid
flowchart TD
  Hover["hover own confirmed row"] --> Pencil["edit control right edge"]
  Pencil --> Kind{room kind}
  Kind -->|CHAT PRIVATE GROUP| Bottom["MessageStream composer edit mode"]
  Kind -->|ANNOUNCEMENT root or reply| Card["that ThreadCard composer"]
  Bottom --> Banner["editing plus first line plus cancel"]
  Card --> Banner
  Banner --> Save["PATCH /messages/:id"]
  Save -->|ok| Row["replace row body plus edited label"]
  Save -->|fail| Banner
```

`replaceConfirmedMessage` is shared by the HTTP `onSuccess` and the socket. On a row with `editedAt` filled, a small locale label sits at the end of the body; it does not take the place of the time permalink.

## Risks / Trade-offs

- [Last-write-wins] → two tabs keep the last save. Mitigation: no version; the composer is not overwritten by the other tab's event.
- [A missed edit, the around cache] → invalidating only `rooms.messages` is not enough. Mitigation: reconnect `messages` prefix.
- [The created handler prepends updated] → a duplicate row. Mitigation: the discriminated union checks `message.updated` first.
- [The mention display text changes, the id stays] → the body string changes, `editedAt` is written, no notification. Expected.
- [The badge does not increase on edit] → a user in the background sees the correction when they open the room. A product decision.

## Migration Plan

1. `messageSchema.editedAt` + `messageUpdatedEventSchema` + the union.
2. Prisma `editedAt` + create-only migration; the `toMessage` map.
3. `MessagesService.update` + notifier diff + `emitMessageUpdated` + Bruno `patch.bru`.
4. Panel API, cache replace, composer mode, pencil / label, i18n.
5. Rollback: if the migration was not applied, the column does not exist; if applied, the column stays null, PATCH is removed, the panel hides the pencil. There is no data conversion back.
