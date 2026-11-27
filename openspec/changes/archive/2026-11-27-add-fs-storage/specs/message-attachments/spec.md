# Spec Delta

## MODIFIED Requirements

### Requirement: Message create claims caller-owned unattached files
`POST /rooms/:roomId/messages` MUST accept an optional `fileIds` array of non-empty strings. The array order MUST become each row's `position` starting at `0`. Duplicate ids in one request MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT persist a message or an attachment. An empty array MUST be treated as no attachments. A successful create MUST persist the `Message` row and the matching `MessageAttachment` rows in one transaction. Each id MUST identify a `File` whose `uploadedById` is the caller and that has no existing `MessageAttachment`. A missing id, a file uploaded by someone else, or a file already attached to any message MUST produce `404` and `FILE_NOT_FOUND` and MUST NOT persist a message or an attachment. The create MUST NOT require a per-message file count or total-byte cap. Each file MUST still obey the existing per-file upload size and MIME rules from the files capability. A rolled-back create MUST leave `File` rows unattached.

#### Scenario: Chat message claims two files
- **WHEN** a project member posts to a `CHAT` room with body `bak` and `fileIds` of two files they just uploaded
- **THEN** the response is that message with two `attachments` in that order and both files are bound to that message

#### Scenario: Duplicate ids are rejected
- **WHEN** a project member posts with `fileIds` that lists the same id twice
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and persists no message

#### Scenario: Another user's file cannot be claimed
- **WHEN** a project member posts with a `fileId` uploaded by someone else
- **THEN** the system responds with `404` and `FILE_NOT_FOUND` and persists no message

#### Scenario: Already attached file cannot be claimed
- **WHEN** a project member posts with a `fileId` that is already attached to another message
- **THEN** the system responds with `404` and `FILE_NOT_FOUND` and persists no message

#### Scenario: Storage disabled rejects fileIds
- **WHEN** the API runs with a leftover `STORAGE_ENABLED=false` and a project member posts with `fileIds` of a file they just uploaded
- **THEN** the message is persisted with that attachment and no `VALIDATION_FAILED` is returned

### Requirement: Composer attaches files without markdown images
The compact composer, the thread post form, and a thread reply composer MUST offer one attach control in the existing format icon row. That control MUST NOT insert markdown image syntax, a heading, a table, a blockquote, or raw HTML. Choosing files, pasting files, or dropping files onto the field MUST upload each allowed file through `POST /files` and MUST show them in a chip rail inside the same composer dock, above the field and send row. A pending image of type `image/jpeg`, `image/png`, `image/gif`, or `image/webp` MUST show an inline local preview in that rail. Other allowed MIME types MUST show a chip with the original name. The member MUST be able to remove a pending file from the rail before send. A compact or reply send MUST be allowed when the trimmed body is non-empty or at least one pending file has a file id. A thread root still MUST require a title. Submitting MUST send those file ids as `fileIds` and MUST clear the rail. Edit mode MUST NOT add, remove, or reorder attachments. The attach control MUST be offered without first probing whether file routes exist. An upload failure MUST stay in the composer as the active-locale error code and MUST NOT enter the outbox.

#### Scenario: Paperclip does not insert image markdown
- **WHEN** a member activates attach in a chat composer and chooses a PNG
- **THEN** the body markdown does not gain image syntax and a preview appears in the composer rail

#### Scenario: Paste uploads
- **WHEN** a member pastes a JPEG into a compact composer with no other clipboard text
- **THEN** the panel uploads that file and shows an inline preview in the rail

#### Scenario: File-only send is enabled
- **WHEN** the compact body is empty and one pending file has a file id
- **THEN** the send control is enabled

#### Scenario: Upload failure stays in the composer
- **WHEN** `POST /files` fails for a chosen file
- **THEN** the composer shows the active-locale error code and the outbox gains no entry

#### Scenario: Attach control without a probe
- **WHEN** a member opens a compact composer outside edit mode
- **THEN** the attach control is offered and the panel has not requested a files availability route

### Requirement: Room members stream attachment bytes through the message
A signed-in caller who can currently see a message's room MUST be able to `GET /messages/:messageId/files/:fileId/content` and receive the stored bytes. The response MUST send the stored `Content-Type` and `Content-Length`, MUST send `Cache-Control` that is `private`, has a long `max-age`, and is `immutable`, and MUST send `Content-Disposition` `inline` when the stored MIME type starts with `image/` and `attachment` otherwise. The caller MUST NOT be required to be the uploader. A missing message, a `fileId` that is not attached to that message, or a storage object that is gone MUST produce `404` and `FILE_NOT_FOUND` when the caller can see the room. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT receive the bytes. A request without a valid session MUST be rejected with `401`. `GET /files/:id` and `GET /files/:id/content` MUST remain successful only for the uploader. The response MUST NOT include a presigned URL, a bucket name, an object endpoint, or `storageKey`.

#### Scenario: Room member reads image bytes
- **WHEN** a project member who did not upload the file requests content for a file attached to a message in a room they can see
- **THEN** the response is `200` with the stored bytes, `Content-Disposition` starting with `inline`, and private immutable caching

#### Scenario: Room member downloads a PDF
- **WHEN** a project member requests content for an attached `application/pdf`
- **THEN** the response is `200` and `Content-Disposition` starts with `attachment`

#### Scenario: Non-member cannot read
- **WHEN** a signed-in user who cannot see the room requests that content
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and does not return the bytes

#### Scenario: Uploader-only file route stays closed
- **WHEN** a room member who is not the uploader requests `GET /files/:id/content` for that attached file
- **THEN** the system responds with `404` and `FILE_NOT_FOUND`

#### Scenario: Unattached id on a visible message
- **WHEN** a project member requests content for a file id that is not attached to that message
- **THEN** the system responds with `404` and `FILE_NOT_FOUND`
