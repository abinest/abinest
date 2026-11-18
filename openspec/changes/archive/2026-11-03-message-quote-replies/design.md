# Design

## Context

See proposal.md — Why. When `MessagesService.createChat` sees `parentId`, it throws `409 ROOM_KIND_INVALID` and writes the row with `parentId: null`. `createAnnouncement` limits the parent to a root with `parentId: null`, stamps `threadId`, and updates the root's `lastActivityAt`. The chat list does not filter on `parentId` (only announcement roots are `parentId: null`). `toMessage` does not carry `replyTo`. `messageWithAuthor` does not join the parent.

Panel `MessageStream` has a hover pencil + `MessageEditBanner` edit mode. The outbox `chat` sends only `{ body }`. `matchesInFlight` requires `event.message.parentId === null` for chat. `writeConfirmed` writes `queryKeys.messages.replies` if `message.parentId` is filled — if a chat quote falls into this path, it is not added to the chat stream.

Prisma `Message.parentId` already exists (`onDelete: Cascade`, index). No migration.

## Goals / Non-Goals

**Goals:**

- On chat / private / group create, an optional `parentId` + a live `replyTo` on read.
- Panel hover Reply, a composer quote strip (edit XOR), a single-layer quote on the row, outbox `parentId`.
- `message.created` has `threadId` null on a chat quote; `message.updated` patches the child `replyTo`.

**Non-Goals:**

- A new column / migration / deletion / `SetNull`.
- The announcement thread model, opening `GET /messages/:id/replies` to chat, a nested quote UI.
- A `message.replied` notification, an automatic mention on Reply.
- A quote bar on the thread card.

## Decisions

### parentId reuse, no separate replyToId

Chat quote and announcement reply share the same column; `room.kind` distinguishes the meaning. The chat list already returns every row; `threadId` stays null on a chat quote, and the root `lastActivityAt` does not move.

Alternative: `replyToId` + `onDelete: SetNull`. There is no deletion in this round; the extra column and migration were rejected. When cascade deletion arrives, quotes go with the parent — the risk is below.

### replyTo read join, no snapshot column

`messageWithAuthor` adds `parent: { include: { author } }`. `toMessage(row, roomKind)` gives `replyTo: null` on an announcement; on chat/private/group, if `parentId` is filled, `{ id, author, bodyPreview }`. `bodyPreview`: the first line of the parent `body`, trimmed, max 80, `…` when cut. If the parent is missing (an FK violation is not expected), `replyTo` is null.

PATCH changes the parent's body; the quoting row's DB does not change. The live join gives the new preview on the next HTTP read. For an open room, the panel writes, inside `applyMessageUpdated`, the `replyTo.bodyPreview` / author of the cache rows with `parentId === updated.id` in place.

### createChat parent validation

`findFirst({ id: parentId, roomId: room.id })` — there is no `parentId: null` filter (quoting a quoted message is free). If missing, `404 MESSAGE_NOT_FOUND`. `title` is still forbidden. Persist `parentId: parent.id`. `emitAfterCommit(room, message, null, null)`.

`createChatMessageSchema` gets an optional `parentId`. `updateChatMessageSchema` stays body-only; the alias with create is removed (`updateMessageSchema` already takes no `parentId`).

### Outbox and cache

`OutboxDraft` / `OutboxItem` have `parentId: string | null` for chat, and for failed persist a quote preview (author label + `bodyPreview`). `createChat({ body, parentId? })`.

`matchesInFlight` chat: `threadId === null` and `parentId` (null if absent) equal to the event.

`writeConfirmed` branches by **kind**: `reply` → `messages.replies(threadId)`; `chat` / `thread` → `rooms.messages`. `message.parentId` does not choose the key.

```mermaid
sequenceDiagram
  participant Panel
  participant Outbox
  participant API as MessagesService
  participant DB
  participant RT as RealtimePublisher

  Panel->>Outbox: enqueue chat plus parentId
  Outbox->>API: POST /rooms/:id/messages
  API->>DB: load parent in same room
  alt parent missing or other room
    API-->>Outbox: 404 MESSAGE_NOT_FOUND
  else archived
    API-->>Outbox: 409 ROOM_ARCHIVED
  else ok
    API->>DB: tx sequence plus message parentId plus mentions
    API->>RT: message.created threadId null
    API-->>Outbox: message with replyTo
    Outbox->>Panel: prepend rooms.messages not replies
  end
```

### Panel quote mode

Hover Lucide Reply, to the left of the pencil; every confirmed row (including your own), not on archive / outbox. `MessageQuoteBanner` has the same layout as the edit strip (emphasis + first line + close). Composer state: Compose | Quote | Edit; Quote↔Edit cancel each other (leaving edit brings the draft back). Reply does not print a mention.

A quoted row is `lead: true`. Clicking the quote bar opens the existing permalink. The preview is a single layer: `replyTo`, the parent's parent is not drawn.

```mermaid
stateDiagram-v2
  [*] --> Compose: room open
  Compose --> Quote: reply on confirmed row
  Quote --> Compose: cancel or successful send
  Compose --> Edit: pencil on own confirmed row
  Edit --> Compose: cancel or successful save
  Quote --> Edit: pencil
  Edit --> Quote: reply
  Quote --> Compose: leave room
  Edit --> Compose: leave room
```

```mermaid
flowchart TD
  Created["message.created chat"] --> Thread{threadId set?}
  Thread -->|yes announcement reply| Replies["prepend messages.replies"]
  Thread -->|no| Stream["prepend rooms.messages"]
  Updated["message.updated"] --> Replace["replace row by id"]
  Replace --> Kids["patch replyTo on cached rows whose parentId is that id"]
```

## Risks / Trade-offs

- [writeConfirmed uses the replies cache by parentId] → a quote is not visible in the stream. Mitigation: the key is the outbox `kind`, not `parentId`.
- [matchesInFlight parentId === null] → the live event does not match a quote, a duplicate row. Mitigation: the chat match compares `parentId`.
- [onDelete Cascade] → when message deletion arrives later, it deletes the quotes too. Mitigation: there is no deletion in this round; when deletion arrives, `SetNull` or a separate column.
- [replyTo is stale until the updated walk] → if the parent edit event is missed, the reconnect HTTP list fixes it with the live join.
- [Two semantics, one column] → the announcement list still has `parentId: null` roots. Chat `threadId` is null. The mapper suppresses `replyTo` by `roomKind`.

## Migration Plan

1. Contracts: `replyTo` + `createChatMessageSchema.parentId`; the PATCH alias split.
2. API: include parent, `toMessage` `replyTo`, `createChat` parent validation; a Bruno create quote example. No migration.
3. Panel: outbox `parentId`, `matchesInFlight`, `writeConfirmed` kind, hover Reply, banner, quote bar, `applyMessageUpdated` child patch, i18n.
4. Rollback: chat rows with a filled `parentId` stay harmless (the old API would ignore / 409); the new client expects `replyTo` — deploy contracts+api+panel together. There is no data conversion back.

## Open Questions

None.
