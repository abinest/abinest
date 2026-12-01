# Proposal

## Why

The maximum upload size and the allowed file types are fixed in `@abinest/contracts`, and the number of attachments per message is not limited. An admin cannot change any of them (issue #33).

## What Changes

- A new `files` settings group holds three limits that apply without a restart:
  - `maxByteSize`: default 10 MiB as today. The only upper bound is 2047 MiB, the largest whole MiB the existing `File.byteSize` column can record.
  - `allowedExtensions`: an allowlist the admin writes. The default `null` allows every file type.
  - `maxAttachments`: attachments per message. The default `null` means no limit.
- **BREAKING:** with default settings every file type can be uploaded. Today only eight MIME types are accepted.
- An attachment's stored MIME type comes from its file extension. The type the client declares is ignored on `POST /files`.
- Every file response sends `nosniff`. Only JPEG, PNG, GIF and WebP are served `inline`; HTML and JavaScript are served with a harmless `Content-Type`.
- Upload routes use one decorator. By default it applies the admin settings. A preset replaces them with fixed rules; the only preset is `image`, used by the avatar upload. Avatar limits do not change.
- The public settings, `GET /system/public`, also return the three limits as `uploadLimits`, so they can be read without a session. The panel validates with them and with the shared presets, and says which limit was broken.
- New error codes `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` and `TOO_MANY_ATTACHMENTS`, all with status `422`. This also fixes a bug: an oversize upload is currently answered with `413`, not the documented `422`, because Nest converts the multer error before the API's exception filter sees it.
- The admin settings page gains a Files tab. New text ships in English and Turkish.
- The text on the whole admin settings page is rewritten in plain language: no environment variable names, and log levels and server details get readable names.
- Lowering or tightening a limit never removes or hides existing files or messages.

**Database:** no schema change, migration or backfill. The `files` group is a row of the existing `system_settings` table under the key `files`, created only when an admin first saves it. `File.mimeType` keeps its column; only how new values are chosen changes, and existing rows are not rewritten. The delta specs MUST state this.

Out of scope:

- A storage quota. It was part of issue #33 and has been dropped from this change.
- A blocklist of file types.
- Checking file content. Type rules rely on the file name, and the `image` preset on the client's declared type.
- Cleaning up uploads that were never attached to a message.

## Capabilities

### New Capabilities

- `upload-policy`: the rules an upload and a message must satisfy, the upload presets, how clients learn the limits and how the panel validates against them.

### Modified Capabilities

- `files`: the upload requirements change, the stored MIME type comes from the extension, and file responses are served safely.
- `message-attachments`: message create enforces the attachment limit, the `inline` rule narrows to four image types, and the composer requirement matches upload on send.
- `user-profile`: avatar upload rejections use the new error codes.
- `system-settings`: the closed group set gains `files`.
- `public-settings`: the public response gains `uploadLimits`.
- `panel-system-settings`: a Files tab.

## Impact

- `packages/contracts`: the `files` settings group, the limits schema, upload presets, shared upload helpers and error codes. `FILE_ALLOWED_MIME_TYPES`, `fileAllowedMimeTypeSchema`, `FileAllowedMimeType` and `FILE_MAX_BYTE_SIZE` are removed.
- `apps/api`: a global upload module and decorator, the files and avatar controllers, file and message services, the exception filter and file response headers. Bruno requests.
- `apps/panel`: pending files, composers, the avatar upload, attachment labels, the system settings page and `en`/`tr` locales.
- New API dependency: `mime-types`. No new environment variable or Docker change.
- A reverse proxy in front of abinest has to allow request bodies a little over the configured size.
- The API holds each upload in memory, so an admin who raises the limit has to give the API enough memory for it.
- A changeset, `abinest/docs` updates, and an update of issue #33, whose text still includes the quota, a fixed safe list of types and unchanged behaviour after an upgrade.
