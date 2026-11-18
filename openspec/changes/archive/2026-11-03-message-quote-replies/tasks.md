# Tasks

## 1. Contracts

- [x] 1.1 Add `replyTo` to `messageSchema`: `null` or `{ id, author: messageAuthorSchema, bodyPreview: string }`. `createChatMessageSchema` should take an optional `parentId` (`string` min 1). `updateChatMessageSchema` should not be an alias of create; only `body` 1–4000. Verify that `pnpm --filter @abinest/contracts typecheck` passes.
- [x] 1.2 Update the contracts test / existing `messages.service.spec` schema assertions: the chat body accepts `parentId`, `title` is still rejected; the PATCH schema rejects `parentId`. Verify that `createChatMessageSchema.safeParse({ body: "merhaba", parentId: "x" }).success` is true.

## 2. API: mapper, create, list/get

- [x] 2.1 `messageWithAuthor` should include the parent + parent.author. `toMessage(row, roomKind)` should give `replyTo: null` for an announcement or an empty `parentId`; for a chat/private/group quote, `bodyPreview` (first line, trim, 80, `…`). Do not add a column/migration to the Prisma schema. Verify the long-line truncation and that `replyTo` is null on an announcement reply with a mapper unit test or a service spec.
- [x] 2.2 `createChat`: accept any message in the same room as `parentId` (including a quoted one); missing/another room `404 MESSAGE_NOT_FOUND`; persist `parentId`; do not touch the parent `lastActivityAt`; `emitAfterCommit(..., null, null)`. Remove the old `409 ROOM_KIND_INVALID` chat parent path. Verify the quote, nested quote, own message, unknown parent, other room, archive and `threadId` null scenarios with a service spec.
- [x] 2.3 The list/get/create/update responses should carry `replyTo`. The chat list should continue to include rows with a filled `parentId` (do not add a filter). Announcement replies should still be `409` in chat. Add a `bruno/messages/create.bru` quote example (body + parentId) or write a second request without breaking the existing create. `pnpm --filter @abinest/api test -- messages.service.spec.ts` should pass.

## 3. Panel: outbox and cache

- [x] 3.1 The outbox `chat` draft should carry `parentId` + a quote preview (author label, `bodyPreview`); `createChat` should send them; a failed localStorage reload should keep the same parent. The `matchesInFlight` chat match should compare `parentId` (null if absent). The `writeConfirmed` key should be replies if the outbox `kind === "reply"`, otherwise `rooms.messages` — it should not use `message.parentId`. Verify that a quote send lands in the stream cache and that `pnpm --filter @abinest/panel typecheck` passes.
- [x] 3.2 After the id replace, `applyMessageUpdated` should update the `replyTo.bodyPreview` / author of rows with `parentId === updated.id` in the same room's caches; the quoting row should not be prepended a second time. Verify that the quote preview changes on a parent edit event.

## 4. Panel: composer and row

- [x] 4.1 `MessageQuoteBanner` (the same layout as the edit strip: emphasis, author + first line, close). `MessageStream` quote mode: Reply does not print a mention, does not overwrite the draft, cancel sends no request, send enters the outbox with `parentId`, edit XOR quote (leaving edit brings the draft back). i18n `en`/`tr` (reply, reply strip, cancel). Verify that the composer one row + the top strip and the locale keys exist.
- [x] 4.2 On a confirmed chat row, a hover Reply (`aria-label`), to the left of the pencil; present on your own and others' rows; absent on outbox/in-flight and archive. A quoted row has a quote bar (single layer) + is always lead; clicking the bar opens `/rooms/:roomId/messages/:parentId`. An outgoing quote row should show the bar too. Do not add a quote bar to the thread card. Verify that the hover/bar/permalink appear in the stream.

## 5. Verification

- [x] 5.1 Verify that `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test -- messages.service.spec.ts`, `pnpm --filter @abinest/panel typecheck` and the relevant lint pass. Verify that there is no new Prisma migration file.
- [ ] 5.2 By hand: Reply to a chat message, the strip, send, a single-layer quote and the permalink in the stream; a second Reply to an already quoted message (only the clicked parent on screen); Reply to your own message; when the parent is edited the quote preview updates in the open room; without a mention there is no new notification type; no Reply in an archive; the announcement room's old thread reply; a failed quote retries with the same parent after reload.
