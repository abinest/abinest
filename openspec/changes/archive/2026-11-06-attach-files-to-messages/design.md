# Design

## Context

See proposal.md for motivation. `File` already stores bytes through `StorageService`; `GET /files/:id/content` is uploader-only by design. `MessagesService.create` already owns a Prisma transaction for sequence, mentions, and private `hiddenAt`. `RichMessageField` swallows file paste/drop. `messageSchema` has no `attachments`. Schema fields, uniqueness, and cascades live in `specs/message-attachments/spec.md`; this document does not restate them.

`StorageModule` is `@Global()` and loaded only when `STORAGE_ENABLED === "true"`. `AuthService` already injects `@Optional() STORAGE_SERVICE`. `MessagesModule` must not import `FilesModule`, or storage would load even when the flag is off.

## Goals / Non-Goals

**Goals:**

- Claim files inside the existing message-create transaction.
- Serve room-member bytes from a message-scoped route, not by widening `/files/:id`.
- Keep panel sends on the session outbox; upload at send, before enqueue, so `localStorage` never holds blobs.
- Purge attached `File` rows and objects when a workspace or room delete removes messages.
- Use the Prisma Client query API for every database read and write.

**Non-Goals:**

- `image-process` variants, Range requests, presigned URLs, a message-delete endpoint, attachment search.

## Decisions

### 1. Wrapper service in `messages/`, primitive stays uploader-only

Add `MessageFilesService` next to `MentionNotifier`. It owns claim, persist, list include, content streaming, snapshot-for-purge, and purge. `MessagesService.create` / list / get / update call it. `FilesService` keeps upload, metadata, uploader content, and delete; delete additionally rejects a row that still has a `MessageAttachment` with `409 FILE_IN_USE`.

Alternative considered: put `roomId` on `File` and open `/files/:id/content` to room members. Rejected because the files spec forbids room binding on the primitive and would make unattached uploads inherit a room.

### 2. Upload then JSON create, not multipart message create

The panel `POST /files` per file, then `POST /rooms/:roomId/messages` with `fileIds`. That keeps mention sanitization, sequence allocation, and private reveal on the existing JSON DTO. The outbox stores ids, not bytes, so failed-entry persistence stays JSON.

Alternative considered: one multipart create. Rejected because it would split the create DTO, break outbox retry, and mix Multer with the mention transaction.

Claim inside `prisma.$transaction`: `file.findMany({ where: { id: { in: fileIds } } })`, then verify count, `uploadedById`, and no existing attachment. Persist `messageAttachment.createMany` with `position = index`. Unique `fileId` is the race backstop; a unique violation maps to `404 FILE_NOT_FOUND` and rolls back so no message is left without its files. No `FOR UPDATE` and no `$queryRaw`.

```mermaid
sequenceDiagram
  participant Panel
  participant FilesAPI
  participant MessagesAPI
  participant DB
  participant Storage

  Panel->>FilesAPI: POST /files multipart
  FilesAPI->>Storage: putObject files/{id}
  FilesAPI->>DB: insert File
  FilesAPI-->>Panel: 201 metadata

  Panel->>MessagesAPI: POST /rooms/:roomId/messages { body?, fileIds }
  MessagesAPI->>DB: tx loadVisibleRoom, claim File rows, insert Message, insert MessageAttachment, mentions
  alt claim fails
    MessagesAPI-->>Panel: 404 FILE_NOT_FOUND
  else commit
    MessagesAPI-->>Panel: 201 Message attachments[]
    Note over MessagesAPI: post-commit message.created
  end
```

### 3. Content GET on `MessagesController`

`GET /messages/:messageId/files/:fileId/content` uses `loadVisibleRoom`, then the join row, then `StorageService.getObject`. Headers: stored MIME and length; `Cache-Control: private, max-age=31536000, immutable` (bytes never replace); image MIME `inline`, others `attachment`. Inject `@Optional() STORAGE_SERVICE`; missing storage returns `404 NOT_FOUND` like avatars. `STORAGE_OBJECT_NOT_FOUND` becomes `FILE_NOT_FOUND`.

Do not register this controller inside `FilesModule`. The path is a message wrapper.

```mermaid
sequenceDiagram
  participant Panel
  participant MessagesAPI
  participant DB
  participant Storage

  Panel->>MessagesAPI: GET /messages/:messageId/files/:fileId/content
  MessagesAPI->>DB: Message + loadVisibleRoom
  alt cannot see room
    MessagesAPI-->>Panel: 404 ROOM_NOT_FOUND
  else no join
    MessagesAPI-->>Panel: 404 FILE_NOT_FOUND
  else
    MessagesAPI->>Storage: getObject
    MessagesAPI-->>Panel: 200 bytes cookie auth
  end
```

### 4. Room and workspace delete snapshot, then cascade, then purge

`WorkspacesModule` imports `MessagesModule` and injects `MessageFilesService`. Before `prisma.room.delete` / `prisma.workspace.delete`, snapshot `{ id, storageKey }` for attachments in that room or workspace through Prisma `findMany`. After the cascade removes messages and join rows, `file.deleteMany` those ids and `storage.deleteObjects` those keys. Object deletes are best-effort after the DB commit so a storage failure cannot resurrect the room.

Prisma `onDelete: Restrict` on `File` is why snapshot-then-cascade-then-file-delete is required. Deleting `File` first would fail while join rows exist.

```mermaid
sequenceDiagram
  participant Admin
  participant WorkspacesAPI
  participant MessageFiles
  participant DB
  participant Storage

  Admin->>WorkspacesAPI: DELETE room or workspace
  WorkspacesAPI->>MessageFiles: listStoredForRoom or Workspace
  MessageFiles->>DB: findMany attachments + files
  WorkspacesAPI->>DB: room.delete or workspace.delete
  Note over DB: Message and MessageAttachment cascade
  WorkspacesAPI->>MessageFiles: purgeStored
  MessageFiles->>DB: file.deleteMany
  MessageFiles->>Storage: deleteObjects
  WorkspacesAPI-->>Admin: 204
```

### 5. Contracts and realtime ride `messageSchema`

Add required `attachments: fileSchema.array()` to `messageSchema` (empty array when none). Add optional `fileIds` to the create envelope. Relax chat/reply Zod so body may be empty when `fileIds.length >= 1` (`superRefine`). Patch schemas stay `.strict()` without `fileIds`. Add `FILE_IN_USE` → 409. `message.created` / `message.updated` already embed `messageSchema`, so mapper include is enough.

`toMessage` maps join rows through the existing `toFile` helper. List/get/create/update/replies use one Prisma include ordered by `position`.

### 6. Panel: local pending files, upload at send, ids in the outbox

`apps/panel/src/api/files.api.ts` wraps `POST /files` and `DELETE /files/:id`. `RichMessageField` stops swallowing paste/drop and emits files; a paperclip `NButton` (tiny circle, same row as format icons) opens the file picker. A chip/preview rail uses the existing context/header slot pattern inside the dock (`DESIGN.md` Rich Message Field). Operate-mode: Naive `NButton` / `NTag` / `NImage` or `<img>`, no themeOverrides.

The composer keeps chosen `File` objects in memory. `POST /files` runs when the member sends, immediately before outbox enqueue, so `localStorage` still never holds blobs. Removing a chip, changing rooms, or unmounting drops the local file and does not upload. If send-time upload already returned an id and that chip is then removed, the panel deletes the unattached file.

Pending images use a local object URL only until send or remove, then revoke. Confirmed images use same-origin `src` on the wrapper content URL with the session cookie, matching `PersonAvatar`.

`OutboxItem` gains `fileIds` (and display metadata that is not raw bytes). `matchesInFlight` also compares attachment ids so two empty-body sends in one room do not collide. Failed persistence stores ids only.

When `STORAGE_ENABLED` is effectively off (upload 404 / files route missing), hide attach.

Panel UI tasks use the Impeccable workflow at apply time against the composer and message row.

## Risks / Trade-offs

- [No per-message count cap] → A member can attach many 10 MiB files. Accepted for v1; MIME and per-file size still apply.
- [Original image bytes in the stream] → A 10 MiB PNG is downloaded per viewer. Immutable private cache and later `md` variants can land without changing the join.
- [Send-time upload then failed enqueue] → A `File` row can remain unattached if upload succeeds and message create fails until retry claims it. Composer attach/remove no longer uploads. v1 has no GC for other orphans.
- [Storage delete after room delete fails] → Room is gone; blob may remain. Best-effort `deleteObjects`; File rows are still removed so `uploadedById` Restrict does not pin the user.
- [Private/group rooms have no delete path] → Those blobs live with the room. No new message-delete API.
- [Unique violation on concurrent claim] → Map to `FILE_NOT_FOUND`; do not leave a message without attachments.

## Migration Plan

Create-only `pnpm --filter @abinest/api db:create-migration -- --name add-message-attachments`. No backfill. Local/dev hard-reset. Rollback: drop the join model and wrapper route; existing `File` rows remain.

## Open Questions

None. Specs lock file-only send, inline image preview, no per-message cap, and purge-on-message-removal.
