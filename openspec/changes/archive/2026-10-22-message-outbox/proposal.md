# Proposal

## Why

When the chat composer sends, it clears the draft, and when the request finishes `MessageStream` clears the same field once more. Text typed while the request is in flight is lost. The send button also stays locked during that time. The same double clear exists for the thread root and the thread reply.

## What Changes

- When a valid chat body, thread title or thread reply is sent, the composer clears that draft once and the item immediately appears in the stream. The composer is not written to again when the request finishes.
- Loading, success and error sit not in the composer but next to the row's time label. An error row shows the translated error code and a resend control. There is no cancel control that drops the row. A failed item stays across a refresh; sign-out deletes it too.
- Only one request is in flight in the same room. An error does not hold the queue. Different rooms do not wait for each other. When the room changes, the box stays.
- Chat send, the thread root and the thread reply do not make the send button busy, do not print a write error in the form, and do not show a short-lived success confirmation. The marker on the row is the feedback for these three writes.
- The control flow of the implementation is in the diagram in `design.md`. The change is not implemented without this diagram.

## Capabilities

### New Capabilities

- `message-outbox`: An outbox that lives in memory for the session; it queues chat, the thread root and the thread reply, shows loading / success / error on the row, and resends a failed one.

### Modified Capabilities

- `message-composer`: During send, the send button does not stay busy. The draft is cleared only at the moment it is sent.
- `panel-directory-shell`: The chat stream and the thread root and reply leave sending to the box. The success confirmation and the write error in the form are removed from these three writes.
- `panel-feedback`: These three writes are outside the rules for a busy control, a write error in the form and a short-lived success confirmation. The marker is on the row.

## Impact

- `apps/panel`: a new Pinia `outbox` store; `MessageStream.vue`, `ThreadList.vue`, `ThreadCard.vue`, `MessageComposer.vue`, `ThreadComposer.vue`, `useRealtimeRooms.ts`, `en.ts` and `tr.ts`. Sign-out empties the box.
- The API, `@abinest/contracts`, Prisma and Bruno do not change. There is no new table, field or migration.
- `room-messages` and `realtime-room-events` stay the same. A live event still produces a single copy with the same message id; the box's matching is in `message-outbox`.
