# Proposal

## Why

There is no way to fix a typo or a missing mention in a message once written. `room-messages` deliberately keeps changing `title` / `body` / `parentId` closed after create; the user has to delete and rewrite, and the permalink and the mention index break.

## What Changes

- A nullable `editedAt` is added to the Prisma `Message` model. Existing rows stay null; there is no backfill. The migration is produced only with the create-only script. `id`, `authorId`, `roomId`, `parentId`, `sequence` and `lastActivityAt` do not change on edit. The delta spec must list every schema field.
- **BREAKING (API shape):** the list, get and create responses and `messageSchema` carry `editedAt` (`string datetime | null`).
- The author updates their own message in a room they can see and that is not archived with `PATCH /messages/:id`. There is no time limit. Body for chat / private / group / announcement reply; title and optional body for an announcement root, with the same trim and length rules as create. Someone else's message is `404` / `MESSAGE_NOT_FOUND`. A room that cannot be seen is `404` / `ROOM_NOT_FOUND`. Archive is `409` / `ROOM_ARCHIVED`. If the content is the same after trim, the row, `editedAt`, the mention index and the event do not change.
- The edit transaction rewrites the mention rows according to the body (an invalid target is `422` / `MENTION_INVALID`, rollback). After commit, `message.mentioned` goes only to **new** targets; the departing person's old notification stays; the author and those already in the index do not get a second notification.
- After commit, `message.updated` is published to the room channel. The unread counter and `lastActivityAt` are not moved. There is still no delete endpoint.
- Panel: on hover over their own confirmed row, a pencil on the right; on an edited row, a small "edited" at the end of the body. The pencil puts the composer into edit mode (chat/private/group: under the room; announcement root and reply: inside that card). A strip shows the target; cancel sends no request; save is busy until the save finishes, the error is in the box, no success toast. The new message draft is set aside and comes back on cancel or success. Edits do not enter the outbox. Touch gestures and a keyboard-focused pencil are outside this round.

`design.md` must show PATCH → mention rewrite → `message.updated` / diff notification and the panel edit mode with a diagram.

## Capabilities

### New Capabilities

- (none)

### Modified Capabilities

- `room-messages`: Immutability after create is lifted; `editedAt`; `PATCH /messages/:id`; the list/get shape.
- `message-mentions`: On edit the index is rewritten; notification only to new targets.
- `realtime-room-events`: `message.updated`; an update missed during reconnect.
- `message-composer`: Composer edit mode, cancel, draft preservation, save busy.
- `panel-directory-shell`: Pencil, "edited", the source row marker, the chat vs card composer.
- `panel-feedback`: The edit save is separate from send: control busy, error in the box, no success acknowledgement.

## Impact

- `apps/api`: Prisma `editedAt`, create-only migration, `MessagesService` PATCH, `MentionNotifier` diff fan-out, `RealtimePublisher.emitMessageUpdated`, Bruno `patch`.
- `@abinest/contracts`: `messageSchema.editedAt`, the update DTO, the `messageUpdatedEventSchema` discriminated union.
- `apps/panel`: `messagesApi.update`, `useRealtimeRooms` in-place update by id (not prepend), `MessageStream` / `ThreadCard` / composers, i18n.
- The directory badge, sequence, permalink path and outbox matching do not change.
