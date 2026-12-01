# Spec Delta

## ADDED Requirements

### Requirement: Stored MIME type comes from the file name
A file uploaded through `POST /files` MUST store the MIME type registered for its extension, or `application/octet-stream` when the extension is unknown or missing. The client's declared type MUST NOT be stored. This MUST NOT change the `File` schema, add a migration or rewrite existing rows.

#### Scenario: Declared type differs
- **WHEN** a caller uploads `photo.png` declared as `text/html`
- **THEN** the stored and returned `mimeType` is `image/png`

#### Scenario: Unknown extension
- **WHEN** a caller uploads `data.qqq` declared as `image/png`
- **THEN** the stored `mimeType` is `application/octet-stream`

#### Scenario: Upgrade
- **WHEN** an instance upgrades to this version
- **THEN** no migration runs for this change and existing `File` rows keep their `mimeType`

### Requirement: File responses are not content-sniffed
Every response that streams stored bytes, for files, message attachments and avatars, MUST send `X-Content-Type-Options: nosniff`.

#### Scenario: Attachment download
- **WHEN** a room member requests an attachment's content
- **THEN** the response has `X-Content-Type-Options: nosniff`

### Requirement: Only raster images are shown inline
A file or attachment content response MUST send `Content-Disposition` `inline` only when the stored MIME type is `image/jpeg`, `image/png`, `image/gif` or `image/webp`, and `attachment` for every other type.

#### Scenario: SVG downloads
- **WHEN** a caller requests the content of an uploaded `.svg` file
- **THEN** `Content-Disposition` starts with `attachment`

#### Scenario: PNG shows inline
- **WHEN** a caller requests the content of an uploaded `.png` file
- **THEN** `Content-Disposition` starts with `inline`

### Requirement: HTML and script content is relabelled
A file or attachment content response whose stored MIME type is HTML, XHTML, JavaScript or ECMAScript MUST send `Content-Type: text/plain`. The stored MIME type and the returned metadata MUST stay unchanged, and the bytes MUST NOT be altered.

#### Scenario: HTML file
- **WHEN** a caller requests the content of an uploaded `page.html`
- **THEN** the response has `Content-Type` `text/plain`, `Content-Disposition` `attachment`, and the original bytes

#### Scenario: Metadata keeps the type
- **WHEN** the uploader reads the metadata of that file
- **THEN** `mimeType` is `text/html`

## MODIFIED Requirements

### Requirement: Upload rejects oversize and disallowed types
An upload to `POST /files` that breaks the size limit or the type allowlist of the upload-policy capability MUST be rejected with `422` and `FILE_TOO_LARGE` or `FILE_TYPE_NOT_ALLOWED` respectively, and MUST NOT persist a row or an object. With default settings the size limit MUST be 10485760 bytes and every file type MUST be accepted. A request with no file part MUST be rejected with `422` and `VALIDATION_FAILED`.

#### Scenario: File larger than 10 MiB
- **WHEN** no `files` row is stored and a signed-in caller uploads an 11 MiB file
- **THEN** the system responds with `422` and `FILE_TOO_LARGE` and persists neither a row nor an object

#### Scenario: Disallowed MIME type
- **WHEN** the allowlist is `["pdf"]` and a signed-in caller uploads `setup.exe`
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED` and persists neither a row nor an object

#### Scenario: Any type by default
- **WHEN** no `files` row is stored and a signed-in caller uploads a 1 KB `application/x-executable` file
- **THEN** the response is `201`

#### Scenario: No file part
- **WHEN** a signed-in caller sends an upload without a file part
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Only the uploader reads metadata and content
`GET /files/:id` MUST return `id`, `originalName`, `mimeType`, `byteSize`, and `createdAt`, and MUST NOT return `storageKey`, `uploadedById`, a password hash, a storage URL, `visibility`, or `roomId`. `GET /files/:id/content` MUST stream the stored bytes with the stored `Content-Type`, except where this capability relabels HTML and script content, and with `Content-Length`, and MUST send `Cache-Control` that forbids shared caching. Both reads MUST require a valid session and MUST succeed only when the caller is the uploader. A missing id, a file uploaded by someone else, or a request without a valid session MUST receive `401` when unauthenticated, or `404` and `FILE_NOT_FOUND` when authenticated but not the uploader or the id is unknown, and MUST NOT receive the bytes.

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
