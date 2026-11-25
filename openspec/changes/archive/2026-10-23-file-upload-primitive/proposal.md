# Proposal

## Why

The storage layer (`StorageService` + RustFS/S3) exists; the file record and HTTP upload/serve do not. Consumers such as the avatar and room attachments will attach to this primitive in separate changes with their own wrappers. If the generic endpoint and schema are not locked first, every consumer opens its own upload path.

## What Changes

- A `File` model is added to Prisma: `uploadedById`, `originalName`, `mimeType`, `byteSize`, unique `storageKey`. There is no `visibility`, `roomId` or `purpose`. The delta spec lists every column, relation, index, cascade and the migration rule. There is no backfill.
- `POST /files` uploads via multipart; the bytes go through the API to `StorageService.putObject`. The client does not call RustFS/S3/presigned URLs. There is no visibility / roomId field in the form.
- `GET /files/:id` metadata, `GET /files/:id/content` body, `DELETE /files/:id` deletes. All three require a session; only the uploader has access. There is no list, replace or panel UI.
- Public/private and room access are outside this change; later wrappers (e.g. RoomFile, avatar) apply their own ACLs.
- Workspace/room deletion does not clean up File rows (there is no room–file link).
- There is no panel screen. Consumer links (avatar, message attachment, composer) are outside this change.

## Capabilities

### New Capabilities

- `files`: A generic file primitive — upload, metadata, content stream, delete; uploader-only access; schema. No access policy and no room link.

### Modified Capabilities

- _(none)_ `workspace-rooms` stays the same.

## Impact

- `@abinest/contracts`: `fileSchema`, mime/size constants; `FILE_NOT_FOUND`.
- `apps/api`: `File` + create-only migration; `src/files/` (opt-in with `STORAGE_ENABLED`); unit tests; `bruno/files/`.
- `apps/panel`: only the `FILE_NOT_FOUND` i18n. No file screen, composer or avatar.
- `room-messages`, `message-composer`, `workspace-rooms`, `admin-users` do not change.
- `design.md` shows the upload/serve flow with Mermaid; the schema truth is in the spec.
