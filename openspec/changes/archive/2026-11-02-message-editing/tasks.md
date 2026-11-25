# Tasks

## 1. Contracts and schema

- [x] 1.1 Add `editedAt` (`string datetime | null`) to `messageSchema`; write `messageUpdatedEventSchema` (`type: "message.updated"`, `roomId`, `message`) and bring it into the `realtimeEventSchema` union. Reuse the create chat / announcement root schemas as the PATCH DTO (reply/chat: body; root: title + optional body; no `parentId`). Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Prisma `Message.editedAt` optional datetime, no default. Generate a create-only migration with `pnpm --filter @abinest/api db:create-migration -- --name message-edited-at`; do not write the SQL by hand; do not add a backfill. `toMessage` should map `editedAt` (null → null). Verify that after `db:generate` the client sees the field and the existing unique/indexes are still there.

## 2. API: PATCH, mention diff, realtime

- [x] 2.1 `MessagesService.update`: visible room, archive `409 ROOM_ARCHIVED`, not the author / unknown `404 MESSAGE_NOT_FOUND`, hidden room `404 ROOM_NOT_FOUND`, the same field rules as create by kind. A no-op (trim title+body the same) should not change the row and `editedAt`, not write mention, not emit an event. When the content changes, write `editedAt`, do not touch `sequence` / `parentId` / `lastActivityAt` / `lastMessageSequence`. Verify the chat body, root title, no-op, foreign author, archive and empty body scenarios with a service spec.
- [x] 2.2 In the same PATCH transaction, read the old `MessageMention`, apply `buildMentionRows`, on invalid `422 MENTION_INVALID` and rollback, on success `deleteMany` + `createMany`. An empty root body should empty the index. `MentionNotifier` should produce `message.mentioned` only for `newTargets \ oldTargets`; it should not delete a notification that dropped out. Verify the new mention, already existing, new `@everyone` and drop scenarios with a notifier/service spec.
- [x] 2.3 `RealtimePublisher.emitMessageUpdated` should write `message.updated` to the room channel; do not emit unread after PATCH. Controller `PATCH messages/:id` + `bruno/messages/patch.bru`. Unauthenticated 401. Verify with a spec that there is no event on commit failure.

## 3. Panel: cache, composer, row

- [x] 3.1 Add `replaceConfirmedMessage`; `useRealtimeRooms` should replace by id in `rooms.messages`, `messages.older/newer/detail/replies` on `message.updated`, a no-op if absent, and created should not fall into the prepend path. Reconnect should also invalidate the `["messages"]` prefix. The HTTP PATCH `onSuccess` should use the same replace. Verify that there is no duplicate copy and that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.2 `messagesApi.update` + `MessageComposer` / thread card edit mode: a strip (editing + target summary + Cancel), setting the draft aside, cancel sends no request, save busy until done, error in the composer, no success toast, does not enter the outbox. Chat/private/group bottom composer; announcement root/reply inside that card; the list's new-root form is not edit. An empty compact body should not go out from the client. i18n `en`/`tr` (edit, editing, cancel, save, edited). Verify that the composer mode stands with typecheck and the locale keys.
- [x] 3.3 On the author's own confirmed row, a hover right pencil (`aria-label`); absent on someone else's, outbox/in-flight and archive. The source row is marked until the edit ends. On a row with `editedAt` filled, a small "edited" at the end of the body; the time label stays in place. The pencil should match the author with `auth.me`. Verify that the pencil/label appear in the stream and in `ThreadCard`.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test -- messages.service.spec.ts mention-notifier.spec.ts`, `pnpm --filter @abinest/panel typecheck` and the relevant lint pass.
- [x] 4.2 By hand: fix your own chat message with the pencil, "edited" and an in-place update in the other session; cancel brings the draft back; no pencil on someone else's message; none in an archive; a new mention gets a notification, an old mention gets no second notification; an announcement root has title+body inside the card; a reply inside the card; a no-op writes no `editedAt`; there is still no delete endpoint.
