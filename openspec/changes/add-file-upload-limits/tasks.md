# Tasks

## 1. Branch

- [x] 1.1 Create git branch `feat/add-file-upload-limits` from the current HEAD; verify with `git branch --show-current`

## 2. Contracts

- [x] 2.1 Add the `files` settings group (bounds, extension entry rules, unique list of 1 to 200) with the ceiling and default size constants, and add it to `systemSettingsSchema`; verify contracts tests cover the defaults, 2146435073, `maxAttachments` 0, an empty list, `.pdf`, `PDF` and a duplicate, and that lint, typecheck and tests pass through Turbo for contracts, API and panel
- [x] 2.2 Add the upload limits schema, `UPLOAD_PRESETS.image` (reusing the avatar constants), `INLINE_MIME_TYPES` and `fileExtensionOf`, keeping the old file constants for now; verify tests cover `Report.PDF`, `backup.tar.gz`, `README`, a trailing dot and `.env`
- [x] 2.3 Add the `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` and `TOO_MANY_ATTACHMENTS` error codes with status 422 and their `en`/`tr` panel messages; verify a contracts test checks the statuses and that contracts and panel typecheck and tests pass

## 3. API upload rules

- [x] 3.1 Add the global `UploadModule` with per-request `limits` and `fileFilter` from the `files` settings, and the `FileUpload(preset?)` decorator whose presets set both `limits` and `fileFilter`; use `@FileUpload()` on `POST /files` and `@FileUpload("image")` on the avatar upload, remove the size and type checks from `FilesService` and `AuthService`, and replace the `MulterError` filter branch with the multipart `PayloadTooLargeException` mapping. Verify HTTP tests built on the real module wiring show: defaults accept any type up to exactly 10 MiB; one byte over gives `422 FILE_TOO_LARGE`; changed size and list apply to the next request without a restart; the list rules of the upload-policy spec (case, last extension, no extension); the `image` preset ignores a lower admin size and a list without images; avatar type and size failures give the new codes; a request without a file still gives `VALIDATION_FAILED`. Move the old service-level size and type tests there

## 4. API stored type and safe serving

- [x] 4.1 Add `mime-types` and its types to the API with pnpm, and store the MIME type derived from the full original file name, falling back to `application/octet-stream`; verify tests cover a spoofed declared type, an unknown extension, no extension and a name longer than 255 characters
- [x] 4.2 Add one helper for file response headers (`nosniff`, `inline` only for `INLINE_MIME_TYPES`, `text/plain` for HTML, XHTML, JavaScript and ECMAScript) and use it for file content, message attachment content and both avatar read routes; verify tests cover PNG, SVG, HTML, JavaScript and PDF, that metadata keeps the stored type, and that every content route sends `nosniff`

## 5. API attachment limit and public limits

- [x] 5.1 Enforce `files.maxAttachments` in `MessageFilesService.prepareFileIds` with `TOO_MANY_ATTACHMENTS`; verify tests cover chat, announcement root and announcement reply, a count at the limit, and no limit by default, with nothing persisted on rejection
- [x] 5.2 Add `uploadLimits` with exactly the three fields to the public settings schema and `GET /system/public`, and add or update the Bruno requests for it and for patching the `files` group; verify contracts tests reject a body without it and HTTP tests cover the defaults without a session and changed and cleared settings on the next read

## 6. Panel upload checks

- [x] 6.1 Read the limits from the public settings query, make `localFileIssue` and the file picker `accept` follow the limits, and make pending files check type, size and count on add and again on a fresh read before uploading, without blocking when the limits are unknown; show a message that names the broken rule in the compact, thread and reply composers (`en`/`tr`) and refresh the public settings after a limit error from the API; verify panel tests cover each rule, a partly accepted selection, a limit lowered before send that uploads nothing and keeps the files, and a failed public settings read
- [x] 6.2 Use `UPLOAD_PRESETS.image` for the avatar picker and its type check with translated type and size errors, and label attachment types without a known name by uppercased extension or `FILE`; verify panel tests cover the labels and the preset checks

## 7. Panel Files tab

- [x] 7.1 Add the Files tab with the size in MiB, the all-types choice and extension list editor, the attachment limit with its unlimited choice, the two notices from the panel-system-settings spec and `en`/`tr` text; compare array values by content in `useSettingsGroup`. Verify panel tests cover MiB to byte conversion, a size above 50, entry normalization and rejection, a blocked empty list, `null` patches, and that restoring a list leaves the draft unchanged
- [x] 7.2 Rewrite the text of every settings tab in plain language (`en`/`tr`): no environment variable or internal component names, readable log level and server detail names, and the file size labelled MB; verify panel tests cover the log level names, the About values and the texts for a server that cannot run calls or store secrets

## 8. Cleanup

- [ ] 8.1 Remove `FILE_ALLOWED_MIME_TYPES`, `fileAllowedMimeTypeSchema`, `FileAllowedMimeType` and `FILE_MAX_BYTE_SIZE` from the contracts; verify a repository search finds no use and that `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass (use `pnpm exec turbo run lint` for package lint)

## 9. Docs and release notes

- [ ] 9.1 Update `abinest/docs`: `guide/concepts.md` (attachments: any type by default, 10 MiB default, what is shown inline, the count limit), `self-hosting/system-settings.md` (the Files tab and its settings; use the new names of the settings page fields, and keep the environment variable names that the page no longer shows; the public settings now include the upload limits; the allowlist is not malware protection), `self-hosting/requirements.md`, `self-hosting/docker-compose.md` and `self-hosting/docker-swarm.md` (a reverse proxy must allow request bodies a little over the configured size, up to 2047 MiB; the API holds each upload in memory, so say what large uploads cost, and that Node's default request timeout ends very slow uploads) and `self-hosting/upgrading.md` (every file type is accepted after the upgrade). If the docs repository is not available, list these pages in the PR description; verify the docs build passes when edited
- [ ] 9.2 Add a changeset in `.changeset/` for contracts, API and panel that states the breaking change in accepted file types, the new settings, the new public settings field and error codes, the removed contract exports and the oversize status fix; verify `pnpm exec changeset status` lists it

## 10. Pull request

- [ ] 10.1 Commit the remaining work, push the branch, and open a pull request against `main`

## Workflow follow-up

- Update issue #33 so it matches this change: no quota, an admin-written allowlist that defaults to every type, and the changed behaviour after an upgrade. Show the user the new text before editing the issue.
- Archive the change after review.
