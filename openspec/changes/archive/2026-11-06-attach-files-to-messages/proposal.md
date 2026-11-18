# Proposal

## Why

Sharing screenshots, PDFs and office files in team chat and thread rooms is part of the daily work; today the composer swallows paste/drag, and the `File` primitive is open only to the uploader. The file API was deliberately left without a room ACL for this consumer; without a message wrapper, a room member cannot see an attachment.

## What Changes

- A `MessageAttachment` join model is added to Prisma: `messageId`, `fileId`, `position`. `fileId` is unique (a file is attached to at most one message). There is no `roomId`, `visibility`, `purpose` or status column on `File`. The delta spec lists each column, relation, index, cascade, unique and the create-only migration rule. There is no backfill; existing messages' attachments stay empty.
- The user selects a file in the composer; `POST /files` runs at send time, then it is claimed with `fileIds` in the `POST /rooms/:roomId/messages` body. The claim writes the message + join rows in the same transaction. Only the uploader's own, not yet attached file is accepted. A file that was selected but removed before sending is not uploaded.
- **BREAKING** The message create/list/get/patch and realtime `message.created` / `message.updated` bodies carry a required `attachments[]` (an empty array if there is no attachment). `storageKey` and `uploadedById` are not returned.
- Chat, private room, group and a thread reply can be sent with at least one file when the body is empty. The title stays required on a thread root; the body and attachment can both be empty (today's root).
- A room member reads the bytes from the `GET /messages/:messageId/files/:fileId/content` wrapper. `GET /files/:id` and its content stay uploader-only.
- An attached file cannot be deleted with `DELETE /files/:id` (`409 FILE_IN_USE`). When a message row is dropped because the room or workspace is deleted, the attached `File` rows and the storage blobs are deleted too. No endpoint that deletes a message on its own is added.
- The panel composer gets a paperclip, paste/drag and a chip strip. Markdown image insertion stays off. `image/jpeg|png|gif|webp` get an inline preview in the stream, the other allowed mimes a chip + download. Editing does not change `fileIds`.
- There is no cap on the number of files or total size per message. 10 MiB per file and the existing mime list stand.
- `design.md` is required and shows the upload → claim → read and the blob purge on room deletion flow with Mermaid.

**Non-goals:** Spotlight/OCR attachment search; an `image-process` variant; presigned URL; a message deletion endpoint; adding and removing attachments on edit; markdown image; `roomId`/`visibility` on the File primitive; a per-room cap; a lightbox.

## Capabilities

### New Capabilities

- `message-attachments`: The message–file join, claim at create time, empty body + file, wrapper content, the `attachments[]` payload, the ban on deleting an attached file, blob purge when a message is deleted (with the room/workspace), the panel paperclip/chip/inline preview.

### Modified Capabilities

- `files`: On an attached file `DELETE /files/:id` returns `409 FILE_IN_USE`; uploader-only metadata/content and the File schema ban (no `roomId`/`visibility`) stand.
- `room-messages`: Create accepts `fileIds`; the chat/reply body becomes optional when there is a file; list/get/create/patch return `attachments`; patch does not change attachments.
- `message-composer`: The paperclip, paste/drag, the chip strip and file-only send; the markdown image ban stands; images inline, the others chips.
- `message-outbox`: The queue holds `fileIds` (it does not hold blobs); it can enter file-only; retry sends the same ids; the outgoing row prints a preview/chip.
- `realtime-room-events`: The message inside `message.created` and `message.updated` includes `attachments`.
- `workspace-rooms`: When a workspace or room is deleted, the File rows and blobs attached to those messages are deleted too.
- `panel-directory-shell`: The chat stream, the thread card and the thread detail show attachments under the body.

## Impact

- `@abinest/contracts`: `fileIds` in the create envelope; `attachments` in `messageSchema`; `FILE_IN_USE`; an empty body + file in the chat/reply schema.
- `apps/api`: `MessageAttachment` + create-only migration; `MessageFilesService`; create claim; content GET; the `FilesService.delete` attached check; purge on workspace/room deletion; unit tests; Bruno.
- `apps/panel`: the `files` API client; composer paperclip/paste/drop; outbox `fileIds`; inline preview and chip on the message row; i18n; a DESIGN.md Rich Message Field note.
- While `STORAGE_ENABLED` is off there is no `POST /files`; a create with filled `fileIds` is `422`; content 404; the paperclip is hidden.
- The database work is counted in the specs; the schema truth is not repeated in `design.md`.
