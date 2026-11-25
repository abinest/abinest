# Design

## Context

See proposal.md — Why. `GET /rooms/:id/messages` is a cursor page (chat `createdAt:desc`, announcement roots). There is no single-message read. `/rooms/:roomId/messages/:messageId` redirects to the `rooms` route and `messageId` is dropped. `MessageStream` is a one-direction infinite query + `pinToBottom`; realtime writes to the head of `queryKeys.rooms.messages(roomId)` with `prependConfirmedMessage`. `routeActiveRoomId` is only `route.name === "rooms"`. `findThreadRoot` walks pages and is not called. The mention `data` already has `roomId` + `messageId`. Prisma does not change.

## Goals / Non-Goals

**Goals:**

- `GET /messages/:id` + an around window with the two directions of the existing list.
- The same `RoomView`; the path carries the focus.
- The bell mention row goes to the same path.

**Non-Goals:**

- A new `around=` query field, new persistence, a notification list route.

## Decisions

### Read-by-id, listReplies access

`MessagesService.get(userId, id)`: `findUnique` → if missing, `MESSAGE_NOT_FOUND` → `loadVisibleRoom(userId, message.roomId)` → `toMessage`. Controller `GET messages/:id`. Bruno `bruno/messages/get.bru`. No new shape in contracts.

Alternative: the room path `GET /rooms/:roomId/messages/:id` — a wrong room in the URL becomes a 404 on the server; the canonical `replace` needs the message's real `roomId`. Rejected.

### Router: the redirect is removed, the same view

```
rooms          /rooms/:roomId
room-message   /rooms/:roomId/messages/:messageId
```

Both are `RoomView`. The `RouterView` `key` is only `roomId`. `routeActiveRoomId` returns `params.roomId` for `rooms` and `room-message` (subscribe, mark-read, foreground). The directory row is still `{ name: "rooms" }`.

Alternative: query `?message=` — the login `redirect` works, but the existing path is reserved and the sharing semantics are weak. Rejected.

### Around: three requests, separate cache

There is no new `around=`. On focus:

1. `GET /messages/:id`
2. `list(roomId, { limit: 20, cursor: id, sort: "createdAt:desc" })` → older
3. `list(roomId, { limit: 20, cursor: id, sort: "createdAt:asc" })` → newer

Keys: `queryKeys.messages.detail(id)`, `messages.older(roomId, id)`, `messages.newer(roomId, id)`. `rooms.messages(roomId)` is only the `/rooms/:roomId` stream. A reconnect invalidate does not delete around. `live` is a local array (`message.created` / outbox after landing).

Screen: `older` (asc) + target + `newer` + (newer.hasMore ? load-newer : ∅) + live. `pinToBottom` only when newer is adjacent and the user is at the live bottom.

```mermaid
flowchart TD
  URL["/rooms/:roomId/messages/:messageId"] --> GetMsg["GET /messages/:id"]
  GetMsg -->|404 MESSAGE_NOT_FOUND| ErrMsg["errors.MESSAGE_NOT_FOUND"]
  GetMsg -->|404 ROOM_NOT_FOUND| ErrRoom["errors.ROOM_NOT_FOUND"]
  GetMsg -->|roomId mismatch| Replace["replace with canonical path"]
  Replace --> GetMsg
  GetMsg -->|ok| Kind{room.kind}
  Kind -->|CHAT PRIVATE GROUP| Around["older + target + newer in parallel"]
  Kind -->|ANNOUNCEMENT + parentId| ThreadReply["root card + showAll + scroll"]
  Kind -->|ANNOUNCEMENT + root| ThreadRoot["root card + scroll"]
  Around --> Render["scroll + focus class"]
  ThreadReply --> Render
  ThreadRoot --> Render
  Around --> Live{"newer.hasMore?"}
  Live -->|yes| Bucket["message.created -> live[]"]
  Live -->|no| Append["message.created -> newer"]
```

Alternative: walking from the newest — the spec forbids. Alternative: a single `around` envelope — the three existing endpoints are enough.

### Thread seek

If the GET is a reply, `parentId` is the root. If `ThreadList` does not have that root on the first page, it puts it in the cache with a GET root and scrolls to the card. For a reply: `showAll`, the replies pages until the target is visible, scroll to the row. `findThreadRoot` is not used (there is no reply in the root list).

### Realtime and read

`useRealtimeRooms` chat `message.created`: if focused and `newer.hasMore`, to `live`; otherwise today's prepend (`rooms.messages` or newer). Mark-read is the visible max `sequence` (including live). Foreground also counts the permalink route as a room.

```mermaid
sequenceDiagram
  participant Bell as NotificationBell
  participant Router
  participant Room as RoomView
  participant API

  Bell->>Bell: markRead mention id
  Bell->>Router: close + /rooms/r/messages/m
  Router->>Room: room-message
  Room->>API: GET /messages/m
  Room->>API: GET room
  alt chat
    Room->>API: list desc cursor=m
    Room->>API: list asc cursor=m
    Room->>Room: scroll focus, pin off
  else thread reply
    Room->>API: list replies until m
    Room->>Room: showAll + scroll
  end
```

### Time label and bell

On a confirmed row the time is a `RouterLink` `room-message`. Primary click: `clipboard` full origin+path, update the path, `useMessage().success` copy i18n. The outbox is not a link. The join copy pattern (`navigator.clipboard`).

Bell: a mention row click → close the popover, `markRead`, `push` the permalink. It navigates even if the mark fails; the error is an `NText` at the destination. The eye has `@click.stop`, only marks. The join row is inert.

## Risks / Trade-offs

- [Prisma cursor `createdAt` + id tie-break] → `orderBy` is already `{ createdAt, id }`; around is the same in both directions.
- [Reconnect `rooms.messages` invalidate] → around is a separate key; continues with the live event.
- [A wrong `name === "rooms"`] → if `room-message` is not counted as an active room too, subscribe/mark-read drop. Mitigation: `routeActiveRoomId` both names.
- [Clipboard permission denied] → `errors.unknown` (the same as the join link).

## Migration Plan

1. API `GET /messages/:id` + Bruno + service spec.
2. Panel router, around stream, thread seek, time link, bell.
3. Rollback: make the route a redirect again, close the GET; there is no data migration.

## Open Questions

None.
