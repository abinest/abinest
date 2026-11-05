# Proposal

## Why

The profile page uploads the selected photo immediately. The server then center-covers it into square `thumb` and `sm` variants, so the face that appears in the already-round `NAvatar` is often the wrong part of the photo. Users need to choose the circular frame before the existing upload runs.

## What Changes

- Intercept the profile avatar file pick with a crop step. Do not upload the original bytes on select.
- Show a Naive modal whose crop surface uses `vue-advanced-cropper` and a circular stencil. The circle stays fixed; the user pans and zooms the photo underneath. No rotate control.
- The mask is visual only. Confirm exports a square raster (at least 512px on the short side when the source allows) and sends that `File` through the existing `POST /auth/me/avatar` multipart field.
- Cancel or dismiss discards the local object URL and does not change the stored avatar.
- The saved avatar preview remains the cookie-authenticated `GET /auth/me/avatar` URL. The crop modal may use a temporary object URL only for the selected local file.
- All new copy goes through TR/EN i18n. Writes keep panel-feedback busy, in-flow error, and success acknowledgement rules.
- `design.md` is required and MUST diagram the file-pick → crop modal → export → existing upload flow.

## Capabilities

### New Capabilities

- None

### Modified Capabilities

- `user-profile`: Profile avatar upload gains a client-side circular crop step before the existing avatar write. API, storage, and image-process behavior stay unchanged.

## Impact

- No database, contract, or API change. `POST /auth/me/avatar`, size and MIME limits, `thumb`/`sm` cover processing, and avatar read/delete stay as specified.
- `apps/panel`: `ProfileView` upload path, a crop dialog, `vue-advanced-cropper` dependency, TR/EN strings.
- `image-process`, `files`, `panel-feedback`, and room avatar display are unchanged. The server still receives one image file and still produces square webp variants; the circle remains a display mask.
- Naive default light/dark themes stay; this is an Operate-mode refinement, not a redesign.
