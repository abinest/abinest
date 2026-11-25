# Proposal

## Why

A message has a persistent id but no shareable address. `/rooms/:roomId/messages/:messageId` returns to the room and drops `messageId`; the mention notification carries `roomId` and `messageId` but the row does not navigate. It is not possible to copy a message and land on the same row.

## What Changes

- `GET /messages/:id` is added. Visibility is the same as the room read. The response is the existing `messageSchema` (including `parentId`, `roomId`). There is no new table, field or migration.
- `/rooms/:roomId/messages/:messageId` is no longer a redirect. The same room screen opens; `messageId` is focused. If the room in the URL is not the message's `roomId`, it is `replace`d to the canonical path.
- In a chat, private and group room, the focus is **an around window**: 20 older + the target + 20 newer, a separate load more at the top and bottom, and live messages after landing in a separate strip. There is no walking from the newest to the target. The normal `/rooms/:roomId` first paint (the newest page, a single load older) does not change.
- In a thread room the target is a root or a reply. The root card is shown; if it is a reply, `showAll` opens and the row is scrolled to. Clicking a card in the list still does not change the route.
- The time label of every committed message is a permalink. A click writes the full URL to the clipboard and updates the path. There is no link on an outbox row.
- Pressing a `message.mentioned` bell row closes the popover, marks the notification read and opens the permalink. The eye icon only marks read. `project.member_joined` does not navigate.
- In a focused chat, read advances to the highest visible `sequence` (including messages in the gap).

**Non-goals:** message editing/deletion, an `around` query parameter, a notification list route, navigation from the join notification, email/SMS sharing, a fake id for the outbox.

`design.md` must show the focus opening, the around/live separation and the bell click with a diagram.

## Capabilities

### New Capabilities

- (none)

### Modified Capabilities

- `room-messages`: An authorized caller reads a single message with `GET /messages/:id`.
- `panel-directory-shell`: A message path opens the room screen focused; chat around + live; thread seek; copying from the time label.
- `notification-inbox`: A `message.mentioned` row opens the permalink and marks the notification read.

## Impact

- `apps/api`: `messages` read-by-id, Bruno. The Prisma schema does not change.
- `@abinest/contracts`: if needed, the existing `messageSchema` is enough for the single-message read; there is no new persisted shape.
- `apps/panel`: router (the redirect is removed), `RoomView` / `MessageStream` / `ThreadList` / `ThreadCard`, the bell row, i18n, clipboard.
- The realtime and directory read endpoints stay the same; the focus cache keys must not mix with `rooms.messages(roomId)`.
