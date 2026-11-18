# Proposal

## Why

Because room screens work only over HTTP, a message another user sends, a thread reply and the unread count do not appear without a page refresh. The message stream needs to be live, and the directory badges need to stay correct across connection losses and multiple devices.

## What Changes

- User-specific and active-room-specific WebSocket streams are added for an authenticated panel session; the room subscription is validated on the server with the existing visibility rules.
- New messages and thread replies are delivered as live events after commit; the client updates the message query cache idempotently.
- Every message gets a monotonically increasing sequence value within its room; the read cursor is kept in `RoomParticipant.lastReadSequence`.
- Participant rows are also created for every project member in workspace `ANNOUNCEMENT`/`CHAT` rooms; this row is only for the read cursor (no hide and no room ACL).
- The directory returns an exact `unreadCount` for every visible room. A live user event updates the badge, while the first load and reconnect reconcile again with the HTTP directory.
- While the room is on screen and the document is visible, the client marks read through the last sequence it displayed; the read result spreads to the same user's other sockets.
- Announcement threads are ordered by the latest root or reply activity; replies are also included in the room unread count.
- Messages remain immutable; this change does not add message update/edit behavior.
- Room-level ACLs and live access-revocation events are outside this change.
- Message writing stays on HTTP `POST`; after a successful transaction commit, the gateway emits. There is no separate `RealtimeOutbox` table; a missed live event is recovered with reconnect/directory.
- **Database:** `Room.lastMessageSequence`, `Message.sequence` / `Message.lastActivityAt` and `RoomParticipant.lastReadSequence` are added to the Prisma schema. The delta specs list every field, index, unique, nullability, default, cascade and the migration/hard-reset rule as a requirement. There is no historical backfill; it is applied to the local/dev DB with a hard reset. The control flow is shown in `design.md` with a Mermaid diagram.

## Capabilities

### New Capabilities

- `realtime-room-events`: Defines the authenticated WebSocket connection, the active room subscription with the existing visibility, user-specific unread/read events, and reconnect reconciliation.

### Modified Capabilities

- `room-messages`: Message/room sequence fields, the live creation event after commit, thread activity order.
- `workspace-rooms`: The `RoomParticipant` read-cursor schema, unread/mark-read behavior, the workspace cursor participant lifecycle.

## Impact

- `apps/api`: WebSocket gateway/module, JWT handshake, message transaction + emit after commit, participant cursor, directory unread.
- `apps/panel`: Socket lifecycle, cache updates, unread badge, reconnect.
- `packages/contracts`: Event and sequence/read schemas.
- `apps/api/prisma`: The schema changes above; create-only migration + hard reset (no backfill).
- Dependencies: NestJS Socket.IO, the panel Socket.IO client; Redis adapter for multiple instances.
