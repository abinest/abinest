# Tasks

## 1. Contracts and schema

- [x] 1.1 Add the `MENTION_INVALID` error code (default status 422), the mention token parse/serialize helpers and the mention candidates / notification `data` Zod shapes to `@abinest/contracts`. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Add the `MessageMentionKind` enum and the `MessageMention` model to Prisma (`message_mentions`, USER/EVERYONE rules, `Message`/`User` relations, `(messageId, userId)` unique, `messageId` and `userId` index, cascade). Generate a create-only migration with `pnpm --filter @abinest/api db:create-migration -- --name message-mentions`. Verify that the migration SQL was not written by hand and that the client sees the model after `db:generate`.

## 2. API: parse, create, candidates, notification

- [x] 2.1 Gather the mentions parse + participant/self validation in a shareable api helper. For an invalid target or self, throw `AppException(MENTION_INVALID, 422)`. Unit test: valid USER, duplicate collapse, EVERYONE single row, non-participant and self rejection. Verify that the tests pass.
- [x] 2.2 In the `MessagesService` create paths (chat / private / group / announcement body / reply), write the `MessageMention` rows in the same transaction. Do not write rows for an empty announcement body. Call `MentionNotifier` after commit. Verify the valid mention create and `MENTION_INVALID` scenarios with Bruno or a service spec.
- [x] 2.3 Add `MentionNotifier`: USER ∪ (EVERYONE → RoomParticipant) − author, userId dedupe, `type: message.mentioned`, `channels: [in_app]`, `data: { messageId, roomId, mentionKind }`. A no-op when notifications are disabled. If the queue fails for one recipient, continue with the others. Verify direct mention, everyone expand, overlap dedupe and disabled behavior with a spec or notifier unit test.
- [x] 2.4 Add the mention candidates endpoint for a visible room (`everyone` + users, excluding the caller; max 5 in name/id order when `q` is absent; name/email filter max 20 when `q` is present). Contracts + Bruno. A room that cannot be seen gets `404 ROOM_NOT_FOUND`. Verify that the endpoint conforms to the contract.

## 3. Panel: popover, serialize, render

- [x] 3.1 Add the mention popover and `errors.MENTION_INVALID` texts to `en.ts` / `tr.ts`. Verify that the keys exist in both languages.
- [x] 3.2 Wire the TipTap mention + `@` suggestion popover into `RichMessageField`: the candidates API, first 5 + filter, `@everyone`, no caller, a stable token on selection, Enter must not submit while the popover is open. Verify that it works at compact and thread densities and that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.3 `renderMessageMarkdown` / `MessageBody` should print user mention and `@everyone` tokens as a chip/span; the `user:` link must not open like an http link; keep sanitization. Verify the look in the stream and in a thread with a sample body.

## 4. Verification

- [x] 4.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/panel typecheck` and the relevant lint/test scripts pass.
- [ ] 4.2 By hand: the `@` popover opens; self is not in the list; selecting a participant produces a token; a non-participant gets an API 422; `@everyone` produces a single EVERYONE row + a notification to the other participants; the author gets no bell; with USER+everyone overlap, a single notification.
