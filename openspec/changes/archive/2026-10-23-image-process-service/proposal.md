# Proposal

## Why

The file upload primitive stores the original bytes; consumers such as the avatar and message attachments cannot yet produce size/format variants. Instead of every consumer opening its own resize path, if a shared CPU transform service is locked now, later wrappers pick profiles from the same catalog.

## What Changes

- An `ImageProcessModule` / `ImageProcessService` without an HTTP endpoint is added to the Nest API: it takes a `Buffer` + a list of named profiles and returns an encoded variant buffer for each profile.
- A fixed catalog inside the service: `thumb` (64×64 cover webp), `sm` (256×256 cover webp), `md` (800w inside webp), `lg` (1600w inside webp); quality 80; no enlargement; for an animated input only the first frame.
- An unknown / empty / duplicate profile → `VALIDATION_FAILED`. A decode/encode failure → `IMAGE_PROCESS_FAILED`.
- The `sharp` dependency is added. File, Storage, Prisma, BullMQ, Bruno, a panel screen and an upload hook are outside this change.
- No database / migration.

## Capabilities

### New Capabilities

- `image-process`: A synchronous image transform with a named profile list; the catalog, input validation, output shape and error codes. No HTTP and no persistent variants.

### Modified Capabilities

- _(none)_ The `files` and storage requirements do not change; this change does not call them.

## Impact

- `@abinest/contracts`: `IMAGE_PROCESS_FAILED` (default status 422); a panel i18n key for consistency.
- `apps/api`: `src/image-process/` (module + service + profiles + unit tests); `AppModule` import; the `sharp` dependency.
- `apps/panel`: only the new error code i18n; no UI.
- Docker: sharp carries its own libvips binary; an extra apt package in the runner only if needed (design note).
- File upload, room messages, composer do not change.
