# Design

## Context

See proposal.md for motivation and the delta specs for behaviour.

- `POST /files` and `POST /auth/me/avatar` each use `FileInterceptor("file", { limits })` with a constant from the contracts, and then check size and type again in their service.
- Multer keeps the whole upload in memory, and the storage write takes that buffer. The documented Swarm stack limits the API to 512 MB.
- `@nestjs/platform-express` resolves its own copy of `multer` (2.4.0), separate from the API's direct dependency (2.5.0). Nest turns a multer size error into `PayloadTooLargeException` before any filter runs, so the `MulterError` branch in `AllExceptionsFilter` never matches an upload.
- Multer accepts `limits` as a function of the request, evaluated once per request. A probe through Nest's `FileInterceptor` confirmed that a changed value applies to the next request. Nest's `MulterOptions` type does not declare the function form.
- `SystemSettingsService.get` reads an in-memory snapshot synchronously.
- Both content routes send `Content-Disposition: inline` for any `image/*` type, and no `nosniff` header was found in the API source. With only eight accepted types this was safe. With every type accepted, an SVG opened on the panel's origin could run script.

## Goals / Non-Goals

**Goals:**

- One place that gives every upload route the admin limits, and one decorator that every upload route uses.
- Preset rules defined once and used by the API and the panel.
- Safe file responses whatever was uploaded, including rows stored before this change.

**Non-Goals:**

- Streaming uploads to disk or to storage.
- A custom multer engine or a custom upload interceptor.
- A MIME database in the panel bundle.

## Decisions

### No product ceiling on the size

The admin picks the size. The settings schema stops at 2047 MiB only because `File.byteSize` is a 32-bit column and a larger file could not be recorded.

- A fixed 50 MiB ceiling, sized for the 512 MB Swarm limit, was rejected: the operator knows their own server.
- Widening the column to `BigInt` was rejected: it needs a migration and a change to how sizes are serialized.
- Streaming uploads to disk was left out: it changes the upload and storage layers. Without it, the Files tab and the docs say what a large limit costs.

### Global multer options with per-request values

A `@Global()` `UploadModule` registers `MulterModule.registerAsync` with `SystemSettingsService` and exports `MulterModule`. Its options are a `limits` function that reads `files.maxByteSize` and a `fileFilter` that reads `files.allowedExtensions`. The factory runs once; both functions run on each request.

- Alternative, a custom interceptor that builds multer per request: more code for what multer already does.
- Alternative, a fixed large limit in the interceptor with the real check in the service: buffers up to that size even when the admin allows 1 MiB.
- Alternative, a `Content-Length` middleware or an Express body limit: body parser limits do not apply to multipart, and the header measures the whole request and can be absent.

The function form of `limits` needs one cast, with a comment naming the type gap.

### One decorator, with presets from the contracts

`@FileUpload()` is `FileInterceptor("file")` and inherits the global options. `@FileUpload("image")` passes local options built from `UPLOAD_PRESETS.image`. Nest merges module and local options shallowly, so a preset MUST set both `limits` and `fileFilter`; leaving one out silently keeps the admin rule. With no preset the decorator passes no `limits` key, because an explicit `limits: undefined` would erase the global one.

The decorator owns size and type. The duplicate checks in `FilesService` and `AuthService` are removed, so each rule has one place. The services keep the missing-file check. `fileFilter` rejects by passing an `AppException`, which Nest leaves unchanged because it is an `HttpException`.

```mermaid
flowchart TD
  A["PATCH /system/settings/files"] --> S[("settings snapshot")]
  P["contracts: UPLOAD_PRESETS.image"]
  R1["POST /files<br/>@FileUpload()"] --> U["UploadModule global options"]
  S -. "read per request" .-> U
  R2["POST /auth/me/avatar<br/>@FileUpload('image')"] --> L["local limits + fileFilter"]
  P --> L
  U --> M["multer"]
  L --> M
  M -- "extension or MIME rejected" --> E1["422 FILE_TYPE_NOT_ALLOWED"]
  M -- "over size" --> E2["PayloadTooLargeException"]
  E2 --> F["AllExceptionsFilter"] --> E3["422 FILE_TOO_LARGE"]
  M -- "accepted" --> SV["service"]
  SV --> T["MIME from extension<br/>(attachments only)"] --> DB[("File row + storage")]
  DB --> C["content routes"]
  C --> H["file response headers:<br/>nosniff, inline for 4 image types,<br/>text/plain for HTML and script"]
  S -. "files.maxAttachments" .-> MC["message create"]
  MC -- "too many fileIds" --> E4["422 TOO_MANY_ATTACHMENTS"]
  S --> G["GET /system/public<br/>uploadLimits"] --> PN["panel: pick check and send check"]
  P --> PN
```

### The filter maps the size error

The dead `MulterError` branch is replaced: a `PayloadTooLargeException` on a `multipart/form-data` request becomes `422 FILE_TOO_LARGE` with a detail that has no number. The multipart condition keeps other 413 sources unchanged. Catching the error inside the decorator with a second interceptor was rejected as an extra layer for one mapping.

### Allowlist by extension, MIME derived on the server

The allowlist compares extensions because browsers report different, empty or generic MIME types for many formats, and extensions are what an admin can write. The stored type comes from `mime-types`, a new API dependency added with pnpm, with `application/octet-stream` as the fallback. `fileExtensionOf(name)` lives in the contracts so the API and the panel cannot disagree. Both use it on the full original name, before the stored name is cut to 255 characters.

- A hand-written catalog of types was rejected: it never stops growing.
- A blocklist was rejected: a type the admin forgets stays allowed.

Presets keep matching the declared MIME type, as the avatar upload does today. The image types are reported reliably, and avatar bytes still have to decode in image processing.

### Safety is applied when a file is served

All content routes use one `@ServeFile()` decorator: the handler returns the stored file's data, and the decorator's interceptor builds the headers and the stream. The handler's return type is checked. Calling a header helper in each controller was rejected because it repeats the same response code in four places. The decorator sets `nosniff`, the disposition from `INLINE_MIME_TYPES` (shared with the panel preview check) and the `text/plain` override for HTML, XHTML, JavaScript and ECMAScript types. It works from the stored type at response time, so no row needs rewriting. SVG and XML keep their type and are downloaded.

### Limits in the public settings

`GET /system/public` returns the three limits as a nested `uploadLimits` object that reuses the contracts' upload limits schema. The panel already reads and refreshes this response. The service copies the three fields one by one instead of spreading the settings group, so a field added to the group later does not become public. As a result the limits, including the extension list, are readable without a session; they hold no secret. A separate signed-in route, `GET /files/limits`, was rejected: it adds a second endpoint and query for the same kind of data.

### Attachment limit

`MessageFilesService.prepareFileIds` is the one call all three create paths already make before their transaction, so the count check goes there.

### Panel

The limits come from the public settings query, which refetches on window focus. The composers check on pick with the cached value, and `createPendingFiles` receives a fresh read before it uploads anything. A failed read never blocks: the API decides. A limit error from the API also invalidates the query. `localIssue` returns which rule broke, and the message names the limit.

Attachment chips label a type the panel has no name for with the uppercased file extension, and `FILE` when there is none.

### Settings draft with a list value

`useSettingsGroup` finds changed fields with `!==`, so an edited and then restored extension list would stay dirty. It compares array values by content. The Files tab shows the size in MiB and converts to bytes in the draft.

## Risks / Trade-offs

- [`UploadModule` missing from the module graph leaves uploads unlimited, because `FileInterceptor` injects its options as optional] → HTTP tests that use the real module wiring and expect a rejection, for both the admin rules and the preset.
- [Per-request `limits` depends on the multer version Nest resolves] → The same tests fail if an upgrade drops it.
- [Every file type is accepted after an upgrade] → State it in the changeset and the upgrade docs. The Files tab warns while all types are allowed. An admin can set a list right away.
- [Extension and declared type can both be faked] → Documented as a sharing rule, not malware protection. Browser safety does not depend on either.
- [A large limit lets any signed-in user exhaust the API's memory: each upload is buffered whole, and a few hundred MiB can crash a 512 MB container] → The default stays 10 MiB. The Files tab and the docs say that the API needs memory for the configured size.
- [Node ends a request that takes longer than its default request timeout, so a very large upload on a slow connection fails] → Not changed here. The docs say so.
- [A corrupt stored `files` row falls back to defaults, which allow every type] → Existing behaviour for every group, and it is logged. Not changed here.
- [If the count limit is lowered between the send check and the message create, the outbox entry fails on every retry and the panel cannot discard it] → The send check makes the window small. The outbox is not changed here.
- [Attachments rejected by a limit after some files were uploaded leave those files uploaded] → The composer already deletes them when they are removed from the rail or it is closed.

## Migration Plan

No database migration or backfill.

Rollback: deploy the previous image. A stored `files` row is ignored, and uploads return to the fixed rules. Files of other types uploaded meanwhile stay, and the previous version would serve an SVG or another `image/*` file among them `inline`. Remove those attachments' rooms or keep the new version if untrusted people can upload.

## Manual verification

- Files tab in light and dark themes: size input, unlimited choices, adding and removing extensions, the all-types warning.
- Composer messages for size, type and count in English and Turkish.
- An SVG and an HTML attachment download instead of opening.
