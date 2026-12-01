# Spec Delta

## Purpose

Defines the rules that uploads and message attachments must satisfy, where those rules come from (admin settings or a fixed preset), and how clients learn them and report a broken one.

## ADDED Requirements

### Requirement: Uploads follow the admin settings by default
Every upload route MUST apply `files.maxByteSize` and `files.allowedExtensions` as resolved when the request arrives, unless the route uses a preset. A change MUST apply to the next upload without a restart.

#### Scenario: Default settings
- **WHEN** no `files` row is stored and a signed-in caller uploads a 10485760 byte file named `tool.exe`
- **THEN** the upload succeeds

#### Scenario: Lowered size applies at once
- **WHEN** an admin sets `maxByteSize` to `1048576` and a caller then uploads a 2 MiB file
- **THEN** the system responds with `422` and `FILE_TOO_LARGE` and persists neither a row nor an object

#### Scenario: Raised size applies at once
- **WHEN** an admin sets `maxByteSize` to `52428800` and a caller then uploads a 40 MiB file
- **THEN** the upload succeeds

### Requirement: The size limit is inclusive and stops the upload
A file of exactly the limit MUST be accepted. A larger file MUST be rejected with `422` and `FILE_TOO_LARGE`, MUST NOT persist a row or an object, and the API MUST stop reading the file once it passes the limit. The error detail MUST NOT depend on a fixed byte value.

#### Scenario: One byte over
- **WHEN** the limit is `1048576` and a caller uploads 1048577 bytes
- **THEN** the system responds with `422` and `FILE_TOO_LARGE`

#### Scenario: Exactly the limit
- **WHEN** the limit is `1048576` and a caller uploads 1048576 bytes
- **THEN** the upload succeeds

### Requirement: The allowlist matches file extensions
When `allowedExtensions` is a list, a file MUST be accepted only if its extension is listed. The extension is the text after the last dot of the file name, compared without case. A file with no extension MUST be rejected. The client's declared MIME type MUST NOT affect the result. A rejected file MUST produce `422` and `FILE_TYPE_NOT_ALLOWED` before its content is stored.

#### Scenario: Listed extension in another case
- **WHEN** the list is `["pdf"]` and a caller uploads `Report.PDF`
- **THEN** the upload succeeds

#### Scenario: Unlisted extension with an allowed MIME type
- **WHEN** the list is `["txt"]` and a caller uploads `app.log` declared as `text/plain`
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED` and persists neither a row nor an object

#### Scenario: Only the last extension counts
- **WHEN** the list is `["gz"]` and a caller uploads `backup.tar.gz`
- **THEN** the upload succeeds

#### Scenario: No extension
- **WHEN** the list is `["pdf"]` and a caller uploads a file named `README`
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED`

#### Scenario: No list
- **WHEN** `allowedExtensions` is `null` and a caller uploads a file named `README`
- **THEN** the upload succeeds

### Requirement: A preset replaces the admin settings
A route that uses a preset MUST apply only the preset's size and declared MIME types, and MUST NOT apply `files.maxByteSize` or `files.allowedExtensions`. The only preset MUST be `image`: at most 5242880 bytes, and `image/jpeg`, `image/png`, `image/gif` or `image/webp`. Presets MUST be published in the shared contracts. A broken preset rule MUST use the same status and error codes as the admin rules.

#### Scenario: Admin size below the preset
- **WHEN** `files.maxByteSize` is `1048576` and a caller uploads a 3 MiB PNG to a route with the `image` preset
- **THEN** the upload succeeds

#### Scenario: Admin list without images
- **WHEN** `files.allowedExtensions` is `["pdf"]` and a caller uploads a PNG to a route with the `image` preset
- **THEN** the upload succeeds

#### Scenario: Not an image
- **WHEN** a caller uploads `application/pdf` to a route with the `image` preset
- **THEN** the system responds with `422` and `FILE_TYPE_NOT_ALLOWED`

### Requirement: Signed-in callers read the upload limits
`GET /files/limits` MUST require a valid session and MUST return `200` with exactly `{ "maxByteSize": number, "allowedExtensions": string[] | null, "maxAttachments": number | null }`, the resolved `files` settings. A successful settings write MUST be reflected without a restart. These values MUST NOT be added to `GET /system/public`.

#### Scenario: Defaults
- **WHEN** a signed-in `USER` requests the limits on a fresh install
- **THEN** the response is `{ "maxByteSize": 10485760, "allowedExtensions": null, "maxAttachments": null }`

#### Scenario: No session
- **WHEN** a caller without a session requests the limits
- **THEN** the system responds with `401`

### Requirement: The panel checks attachments early
The composers MUST check each chosen, pasted or dropped file against the current limits. A file that breaks a rule MUST NOT enter the pending rail. The panel MUST say which rule broke, with the maximum size, the allowed extensions or the attachment count. With an allowlist the file picker MUST be restricted to it; with none it MUST accept any file. While the limits are unknown the panel MUST NOT block a file.

#### Scenario: Too large
- **WHEN** the limit is 10 MiB and a member picks an 11 MiB file
- **THEN** the file is not added and the message names the 10 MB limit in the active locale's format

#### Scenario: Type not allowed
- **WHEN** the list is `["pdf", "png"]` and a member drops `notes.txt`
- **THEN** the file is not added and the message lists `pdf` and `png`

#### Scenario: More files than allowed
- **WHEN** `maxAttachments` is `2` and a member with an empty rail picks three files
- **THEN** two files are added and the message names the limit of 2

#### Scenario: Limits unavailable
- **WHEN** the limits request has failed and a member picks a file
- **THEN** the file is added and the API decides when it is uploaded

### Requirement: The panel rechecks before sending
Before uploading pending files, the panel MUST read the current limits and check every pending file and their count again. When a rule is broken, it MUST NOT upload or send, MUST keep the draft and the pending files, and MUST show which rule broke. If the limits cannot be read, the panel MUST continue and let the API decide. A limit error returned by an upload MUST be shown in the composer in the active locale.

#### Scenario: Limit lowered while composing
- **WHEN** a member has three pending files and an admin sets `maxAttachments` to `2` before the member sends
- **THEN** nothing is uploaded, no outbox entry is created, the three files stay in the rail and the message names the limit of 2

### Requirement: The panel checks avatars against the preset
The avatar upload MUST use the `image` preset for its file picker and for checking the chosen file's type, and MUST show a translated error for a rejected type or size.

#### Scenario: Unsupported avatar type
- **WHEN** a user picks a PDF as their avatar
- **THEN** no crop dialog opens and a translated error is shown

### Requirement: Tighter limits keep existing content
Changing a `files` setting MUST NOT delete, hide or block reading any stored file, message or avatar. Claiming already uploaded files on a message MUST NOT check their size or type again.

#### Scenario: Type removed after upload
- **WHEN** a message has a `zip` attachment and an admin then sets the list to `["pdf"]`
- **THEN** the attachment is still listed and its content can still be downloaded

#### Scenario: Count lowered after posting
- **WHEN** a message has five attachments and an admin sets `maxAttachments` to `1`
- **THEN** the message still returns five attachments
