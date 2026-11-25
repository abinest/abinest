# Tasks

## 1. Shared contracts

- [x] 1.1 Add `FILE_IN_USE` to `errorCodeSchema` with default status `409`, export it, and verify `ErrorCode.FILE_IN_USE` typechecks and maps to 409.
- [x] 1.2 Add required `attachments` (`fileSchema` array) to `messageSchema`, optional unique `fileIds` to `createMessageSchema`, and `superRefine` on chat/reply schemas so a trimmed body of 1–4000 or a non-empty `fileIds` array is valid; verify parse of file-only chat, body-only chat, duplicate `fileIds` failure, and empty attachments array.
- [x] 1.3 Keep patch schemas `.strict()` without `fileIds` and verify a patch body that includes `fileIds` fails Zod parse.

## 2. Database schema

- [x] 2.1 Add the `MessageAttachment` Prisma model and Message/File relations exactly as `specs/message-attachments/spec.md` requires (`message_attachments`, Restrict on `fileId`, Cascade on `messageId`, unique `fileId`, unique `(messageId, position)`, index `messageId`). Do not add `roomId`/`visibility`/`purpose` on `File`. Verify `schema.prisma` matches those fields and cascades.
- [x] 2.2 Produce the migration only with `pnpm --filter @abinest/api db:create-migration -- --name add-message-attachments` and regenerate the client. Do not hand-edit SQL and do not add a backfill. Verify the new migration folder exists and contains only generated SQL.

## 3. Claim, persist, and message payloads

- [x] 3.1 Add `MessageFilesService` in `apps/api/src/messages/` with Prisma Client `findMany`/`createMany` claim+persist helpers, export it from `MessagesModule`, and inject it into `MessagesService`. Do not import `FilesModule`. Verify the module still boots with `STORAGE_ENABLED` unset.
- [x] 3.2 Extend `toMessage` and the shared Prisma include so every list/get/create/update/replies payload has `attachments` ordered by `position` (empty array when none) and omits `storageKey`/`uploadedById`. Verify mapper tests for zero, one, and two files.
- [x] 3.3 Claim `fileIds` inside the existing create transaction (chat, private, group, announcement root, announcement reply): caller-owned, unattached, duplicate ids → `422 VALIDATION_FAILED`, missing/foreign/already-attached → `404 FILE_NOT_FOUND`, unique violation → `FILE_NOT_FOUND` and rollback. Verify service tests cover each branch and that a failed claim leaves no message row.
- [x] 3.4 Allow empty stored `body` when `fileIds` is non-empty for chat/private/group/reply; keep announcement title required; skip mention rows on empty body; keep private `hiddenAt` clear on file-only private create. Verify file-only chat, file-only quote, file-only reply, file-only private reveal, and empty chat without files still `422`.
- [x] 3.5 Reject `fileIds` on patch, leave join rows unchanged, and allow a blank chat/reply body patch only when the message already has attachments. Verify patch tests for unchanged attachments, rejected `fileIds`, and file-only empty-body save.

## 4. Wrapper content and file delete

- [x] 4.1 Add `GET /messages/:messageId/files/:fileId/content` on `MessagesController` using `loadVisibleRoom` then join then `StorageService.getObject` (`@Optional()`). Set private immutable cache, image `inline` / other `attachment`. Verify room member `200`, non-member `404 ROOM_NOT_FOUND`, missing join `404 FILE_NOT_FOUND`, no session `401`, storage off `404 NOT_FOUND`.
- [x] 4.2 In `FilesService.delete`, if a `MessageAttachment` exists for that file, throw `FILE_IN_USE` and do not delete the object. Verify attached delete is 409, unattached uploader delete remains 204, and a non-uploader still gets `FILE_NOT_FOUND`.

## 5. Room and workspace purge

- [x] 5.1 Snapshot attached `{ id, storageKey }` with Prisma `findMany` before `WorkspacesService.removeRoom` / `remove`, then after `room.delete` / `workspace.delete` `file.deleteMany` and `storage.deleteObjects`. Import `MessagesModule` from `WorkspacesModule`. Verify tests that a deleted room's attached File row and `deleteObjects` keys are gone, and that a room without attachments still deletes.
- [x] 5.2 Confirm no `$queryRaw` / `$executeRaw` was added for claim, list, content, or purge. Verify the diff uses only Prisma Client query APIs.

## 6. API examples

- [x] 6.1 Update Bruno message create examples with `fileIds` and add `bruno/messages/file-content.bru` plus a files-delete attached 409 case. Verify the collection documents create-with-files, content GET, and `FILE_IN_USE`.

## 7. Panel contracts and outbox

- [x] 7.1 Add `files.api.ts` (`POST /files` multipart, parse `fileSchema`) and a same-origin helper for `/messages/:messageId/files/:fileId/content`. Verify client tests parse metadata and build the content URL without an `Authorization` header.
- [x] 7.2 Extend `OutboxItem` / failed `localStorage` with `fileIds` (no file bytes), update `matchesInFlight` to compare attachment ids, and allow file-only enqueue. Verify tests for file-only enqueue, retry sending the same `fileIds`, reload keeping failed ids, and two empty-body in-flight messages not colliding.
- [x] 7.3 Add `errors.FILE_IN_USE` and attach/composer strings to both `en.ts` and `tr.ts`. Verify locale parity checks pass.

## 8. Panel composer and stream UI

- [x] 8.1 Run the Impeccable workflow once this session against `RichMessageField.vue`, read `apps/panel/PRODUCT.md` and `apps/panel/DESIGN.md`, then add the attach control to the format icon row, stop ignoring paste/drop, and add a chip/preview rail inside the dock. Verify compact field+send stay one row and markdown image is still not inserted.
- [x] 8.2 Keep chosen files local until send, upload remaining files through `POST /files` only when claiming for the outbox, enable send when body or pending files exist, clear the rail on send, delete an unattached file if it was uploaded then removed, and keep upload failures in the composer (`errors.*`) out of the outbox. Verify file-only send, paste JPEG preview, remove-before-send does not upload, and failed upload does not enqueue.
- [x] 8.3 Render confirmed and outgoing attachments below the body in `MessageStream`, `ThreadCard`, and isolated thread: images as cookie-authenticated `<img src>` to the wrapper content URL, other MIME as chips that download that URL. Verify a PNG shows inline, a PDF is a chip, empty body still shows the image, and markdown `![]()` is not fetched.
- [x] 8.4 Hide attach when storage/files are unavailable, and keep edit mode from changing attachments while allowing empty-body save on a message that already has files. Verify archived rooms still have no composer and edit of a text-only message still rejects a blank body.
- [x] 8.5 Update `DESIGN.md` Rich Message Field notes for the attachment rail and verify UI at the desktop and narrow composer widths the panel ships.

## 9. Quality gates

- [ ] 9.1 Run root `pnpm lint`, `pnpm typecheck`, and `pnpm test`, fix regressions from this change, and record all three passing.
- [x] 9.2 Run `pnpm build` and `openspec validate attach-files-to-messages --strict`, and verify both succeed before review.
