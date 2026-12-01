---
"@abinest/contracts": minor
"@abinest/api": minor
"@abinest/panel": minor
---

**Breaking:** admins set the file upload limits in the panel, and by default every file type can be uploaded.

- Before, only JPEG, PNG, GIF, WebP, PDF, plain text, `.docx` and `.xlsx` files were accepted. After the upgrade every type is accepted, including programs. To restrict them, list the allowed extensions under Settings > Files.
- Settings > Files has three limits that apply without a restart: the maximum file size (default 10 MB, up to 2047 MB), the allowed file extensions (default: every type) and the number of files per message (default: no limit). The list is matched against file names and does not inspect content. Lowering a limit never removes or hides existing files.
- The API holds each upload in memory. Before you raise the size limit, give the API enough memory, and let your reverse proxy accept requests a little larger than the limit. An upload that takes longer than 5 minutes to arrive fails. The Swarm stack limits the API to 512 MB.
- An attachment's type now comes from its file extension, not from what the client declares. Every file response sends `nosniff`. Only JPEG, PNG, GIF and WebP are shown in the browser; everything else, now including other image types and PDF, is downloaded, and HTML and JavaScript are sent as plain text. Before you roll back, note that the previous version shows any file with an image type, SVG included, in the browser.
- The public settings, `GET /api/v1/system/public`, now include `uploadLimits` and can be read without signing in. The admin settings have a new `files` group.
- Fix: an upload that is too large is answered with `422` as documented, not `413`. The new error codes are `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` and `TOO_MANY_ATTACHMENTS`. A rejected avatar upload uses the first two.
- The panel checks files against the limits when they are added and again before sending, and says which limit was broken.
- The settings page is rewritten in plain language. It no longer shows environment variable names; the documentation lists them.
- `@abinest/contracts` adds `uploadLimitsSchema`, `UploadLimits`, `UPLOAD_PRESETS`, `INLINE_MIME_TYPES`, `fileExtensionOf` and related constants, and adds `uploadLimits` to the public settings schema. It removes `FILE_ALLOWED_MIME_TYPES`, `fileAllowedMimeTypeSchema`, `FileAllowedMimeType` and `FILE_MAX_BYTE_SIZE`.
- No database migration.
