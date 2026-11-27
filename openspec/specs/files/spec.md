# files Specification

## Purpose

Defines how a signed-in user uploads a file through the API, reads the metadata and content of their own file, and deletes it. Visibility and room binding are outside this capability; wrappers decide.

## Requirements

### Requirement: File schema stores metadata and a storage key
The Prisma schema MUST add a `File` model mapped to `files` with: required `id` (cuid default), required `uploadedById`, required `originalName`, required `mimeType`, required `byteSize` (integer), required unique `storageKey`, required `createdAt` (default now), and required `updatedAt`. `uploadedById` MUST reference `User.id` with `onDelete: Restrict`. The schema MUST index `uploadedById`. `User` MUST gain a `files` relation. The schema MUST NOT include `visibility`, `roomId`, a `FileVisibility` enum, a `purpose` column, a file-status enum, or a relation from `Room` to `File`. Existing User fields, indexes, and cascades MUST remain. Database schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT include a data backfill. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical rows.

#### Scenario: New file row shape
- **WHEN** the schema is applied
- **THEN** a `files` table exists with the fields, uniqueness, indexes, and relations above and without `visibility` or `roomId`

#### Scenario: Uploader restrict
- **WHEN** a user still owns a `File` row
- **THEN** deleting that user is rejected by the database

### Requirement: A signed-in caller uploads a file
A signed-in caller MUST be able to upload one file through the API as multipart bytes. The request MUST include the file part and MUST NOT require `visibility` or `roomId` fields. A successful upload MUST persist a `File` row, MUST store the bytes only through the server-side storage backend, MUST return `201` with `id`, `originalName`, `mimeType`, `byteSize`, and `createdAt`, and MUST NOT return `storageKey`, `uploadedById`, email, a storage URL, `visibility`, or `roomId`. A request without a valid session MUST be rejected with `401` and MUST NOT persist a row or an object.

#### Scenario: Upload succeeds
- **WHEN** a signed-in caller uploads an allowed 100 KB PNG
- **THEN** the response is `201`, the body has `id` and `mimeType`, and omits `storageKey` and `visibility`

#### Scenario: Upload without a session
- **WHEN** a caller uploads without a valid session
- **THEN** the system responds with `401` and persists neither a row nor an object

### Requirement: Upload rejects oversize and disallowed types
An upload whose declared size is greater than 10485760 bytes MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT persist a row or an object. An upload whose MIME type is not one of `image/jpeg`, `image/png`, `image/gif`, `image/webp`, `application/pdf`, `text/plain`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, or `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT persist a row or an object. A request with no file part MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: File larger than 10 MiB
- **WHEN** a signed-in caller uploads a 11 MiB allowed-type file
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and persists neither a row nor an object

#### Scenario: Disallowed MIME type
- **WHEN** a signed-in caller uploads a `application/x-executable` file
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and persists neither a row nor an object

### Requirement: Only the uploader reads metadata and content
`GET /files/:id` MUST return `id`, `originalName`, `mimeType`, `byteSize`, and `createdAt`, and MUST NOT return `storageKey`, `uploadedById`, a password hash, a storage URL, `visibility`, or `roomId`. `GET /files/:id/content` MUST stream the stored bytes with the stored `Content-Type` and `Content-Length` and MUST send `Cache-Control` that forbids shared caching. Both reads MUST require a valid session and MUST succeed only when the caller is the uploader. A missing id, a file uploaded by someone else, or a request without a valid session MUST receive `401` when unauthenticated, or `404` and `FILE_NOT_FOUND` when authenticated but not the uploader or the id is unknown, and MUST NOT receive the bytes.

#### Scenario: Uploader reads content
- **WHEN** the uploader requests content for their file with a valid session
- **THEN** the response is `200` and the body is the stored bytes

#### Scenario: Other user cannot read
- **WHEN** a signed-in user who did not upload the file requests its metadata or content
- **THEN** the system responds with `404` and `FILE_NOT_FOUND`

#### Scenario: No session on content
- **WHEN** a caller with no session requests content
- **THEN** the system responds with `401`

#### Scenario: Metadata hides storage identity
- **WHEN** the uploader reads metadata
- **THEN** the response includes `id`, `originalName`, `mimeType`, `byteSize`, and `createdAt`, and omits `storageKey` and `uploadedById`

### Requirement: Only the uploader deletes a file
A signed-in caller MUST be able to delete a file they uploaded when that file has no `MessageAttachment` row. A successful delete MUST remove the `File` row and the stored object and MUST respond with `204`. A later metadata or content GET for that id MUST return `404` and `FILE_NOT_FOUND`. When the file is attached to a message, `DELETE /files/:id` MUST respond with `409` and `FILE_IN_USE` and MUST NOT remove the row or the object. A missing id, or a file uploaded by someone else, MUST produce `404` and `FILE_NOT_FOUND` and MUST NOT remove the row or the object. A request without a valid session MUST be rejected with `401`. The system MUST NOT expose an operation that lists files or replaces bytes after create.

#### Scenario: Uploader deletes
- **WHEN** the uploader deletes their file that is not attached to a message
- **THEN** the response is `204` and a later content GET returns `404` and `FILE_NOT_FOUND`

#### Scenario: Other user cannot delete
- **WHEN** a signed-in user who did not upload the file deletes it
- **THEN** the system responds with `404` and `FILE_NOT_FOUND` and the file remains

#### Scenario: Attached file cannot be deleted
- **WHEN** the uploader deletes a file that is attached to a message
- **THEN** the system responds with `409` and `FILE_IN_USE` and the file remains

### Requirement: Clients never call the storage backend
File bytes MUST enter and leave the system only through the file HTTP API or server-side services that use the storage abstraction. A successful upload or download response MUST NOT include a presigned URL, a public URL, a bucket name, an object endpoint, a filesystem path, or `storageKey`. File write and read routes MUST be available on every install, whichever storage driver is configured.

#### Scenario: Response has no storage URL
- **WHEN** a signed-in caller uploads a valid file
- **THEN** the JSON body has no URL pointing at the storage backend and no `storageKey`

#### Scenario: Storage disabled
- **WHEN** the API runs with a leftover `STORAGE_ENABLED=false` and no other storage variable, and a signed-in caller uploads an allowed file
- **THEN** the response is `201` and a `File` row is persisted
