# Design: open-thread-detail-screen

## Context

See proposal.md for motivation. `RoomView` already shares `/rooms/:roomId` and `/rooms/:roomId/messages/:messageId` (`rooms` / `room-message`). `AppLayout` keys `RouterView` on `roomId` only, so list ↔ permalink does not remount the view. For `ANNOUNCEMENT`, both routes currently mount `ThreadList`, which `GET`s the focused message, prepends the root into `queryKeys.rooms.messages(roomId)`, scrolls to the card, and on a reply sets `showAll` and pages `listReplies` until that row exists.

`ThreadCard` is the mini-conversation: last three replies, in-place expand, reply composer, hover edit. Title is inert `NText`. `MessagePermalinkTime` copies the `room-message` URL and does not navigate. Unused locale `rooms.back` already exists (EN/TR). Directory highlighting and room subscribe already treat `room-message` as a room route. No API or Prisma change.

## Goals / Non-Goals

**Goals:**

- Branch `RoomView` so announcement + `messageId` mounts one isolated card and never the root list.
- Reuse `ThreadCard` (not a stream) with all replies loaded.
- List title + trailing open control are `RouterLink`s to the root permalink; time label copies and does not navigate.

**Non-Goals:**

- New routes, query keys for around-thread, or fetching `rooms.messages` on the detail path.
- Changing chat around-window or mention/Spotlight callers.

## Decisions

### 1. `RoomView` branches; `ThreadList` drops seek

```mermaid
flowchart TD
  Route["RoomView rooms or room-message"] --> RoomGet["GET /rooms/:roomId"]
  Route --> MsgId{"messageId in path?"}
  RoomGet --> Kind{room.kind}
  Kind -->|"CHAT PRIVATE GROUP"| Stream["MessageStream"]
  Kind -->|ANNOUNCEMENT| Ann{"messageId?"}
  Ann -->|no| List["ThreadList\nGET /rooms/:id/messages roots"]
  Ann -->|yes| MsgGet["GET /messages/:messageId"]
  MsgGet -->|404| Err["errors.MESSAGE_NOT_FOUND no composer"]
  MsgGet -->|roomId mismatch| Replace["router.replace canonical room-message"]
  Replace --> MsgGet
  MsgGet -->|ok| Detail["ThreadDetail + one ThreadCard isolated"]
  List --> Open["RouterLink title and open control"]
  Open --> Route
  Detail --> Back["RouterLink name rooms / rooms.back"]
  Back --> List
```

`ThreadList` loses `focusMessageId`, the extra `messages.detail` query, prepend-on-focus, and scroll-to-card. Those exist only to fake a detail screen inside the feed.

Alternative: keep `ThreadList` mounted and CSS-hide other cards. Rejected: still pays the roots infinite query and violates “MUST NOT show other threads”.

### 2. `ThreadDetail` wraps one `ThreadCard`

New `ThreadDetail.vue` (not a second conversation widget):

- Receives `roomId`, `readOnly`, and the focused `Message` already loaded by `RoomView` (same `queryKeys.messages.detail` used for `focusError`).
- Root = `message.parentId == null ? message : GET /messages/:parentId`. Parent 404 → `MESSAGE_NOT_FOUND`.
- Renders a leading `RouterLink` to `{ name: "rooms", params: { roomId } }` with `t("rooms.back")`, then one `ThreadCard` with `isolated`.
- Calls `useActiveRoomMarkRead` from the card’s `rendered-sequence`, same as `ThreadList`.
- While the focused query or parent GET is pending, `RoomPendingState` `variant="replies"`. Does not mount `ThreadList`.

`ThreadCard` gains `isolated?: boolean` (default false):

- `true`: `showAll` on immediately, `fetchNextPage` until `hasNextPage` is false (existing `revealAll`), hide the list open control, do not treat the title as a list navigation link.
- `false`: last-three default; title and open control are `RouterLink` `{ name: "room-message", params: { roomId, messageId: thread.id } }`.

Reply composer, edit, outbox rows, and realtime `queryKeys.messages.replies(threadId)` stay on the card in both modes.

Alternative: chat-like stream + bottom dock. Rejected in exploration (option A).

Alternative: new `/rooms/:roomId/threads/:threadId`. Rejected: mention, Spotlight, and time hrefs already use `room-message`.

### 3. Title + open control, back in the content frame

Operate-mode: named Naive controls, no new header identity.

- Title: `RouterLink` styled as the existing strong title (not a second card).
- Open control: trailing `NButton` `quaternary` `size="tiny"` with a lucide chevron, `aria-label` from new `rooms.openThread` (EN/TR). Visible on the title row. Same `to` as the title. Archived list still shows both links.
- Back: content-frame `RouterLink` above the isolated card, matching `UserDetailView` / `ProjectDetailView`. Do not put it in `RoomHeader`; that strip stays room identity (name, kind, roster).

```mermaid
sequenceDiagram
  participant U as User
  participant RV as RoomView
  participant TD as ThreadDetail
  participant Card as ThreadCard
  participant API as API
  U->>RV: room-message announcement
  RV->>API: GET /rooms/:id
  RV->>API: GET /messages/:messageId
  RV->>TD: focused Message
  alt parentId set
    TD->>API: GET /messages/:parentId
  end
  TD->>Card: isolated root
  Card->>API: GET /messages/:rootId/replies until complete
  Note over RV: ThreadList not mounted
  U->>TD: rooms.back
  TD->>RV: name rooms
```

### 4. Time label copies only

`MessagePermalinkTime` resolves the `room-message` href, copies the absolute URL, and shows `rooms.permalinkCopied`. `@click.prevent.stop` keeps the click from following the link or hitting the title. New-tab / middle-click still use the `href` and land on the isolated card. Failure to copy shows `errors.unknown`. The click MUST NOT `router.push`.

### 5. Cache and realtime

No new query keys. Detail uses `messages.detail` + `messages.replies(rootId)` only. Do not read or write `rooms.messages(roomId)` to seek. Replies committed on the list or via socket still land in `messages.replies`; returning to the list reuses the roots infinite query. `isRoomRouteName` is unchanged, so subscribe / foreground mark-read keep working on `room-message`.

## Risks / Trade-offs

- **[List and detail both remain conversations]** → Accepted. Show-all, reply, and edit stay on the list; title/open/time leave. Spec states which activations change the route.
- **[Long threads load every reply on detail]** → Same `listReplies` paging as today’s “show all”; no around-window. Revisit only if reply volume needs it.
- **[Time click stays on the list]** → Copy only; title and the open control remain the in-app path to detail. New-tab still opens the permalink.
- **[RouterView key is roomId]** → `RoomView` stays mounted; the branch swaps `ThreadList` / `ThreadDetail` without losing the room query or roster drawer.

## Migration Plan

Panel-only. Deploy with the SPA. No schema, backfill, or API version bump. Rollback is reverting the panel change; existing permalinks keep working as list-seek if rolled back.

## Open Questions

None.
