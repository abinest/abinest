# Design: profile-avatar-circular-crop

## Context

See proposal.md for motivation and `specs/user-profile/spec.md` for the crop-step contract. `ProfileView` currently sends the picked file through `NUpload` `custom-request` into `authApi.uploadAvatar`. The API and `image-process` `thumb`/`sm` cover catalog stay unchanged. Saved preview already uses the cookie-authenticated `GET /auth/me/avatar` URL; that must not become a blob fetch.

## Goals / Non-Goals

**Goals:**

- Insert a client-only crop dialog between file pick and the existing multipart upload.
- Keep the circle as a preview mask; persist a square jpeg the server can cover-scale.
- Stay inside Naive overlay + i18n + panel-feedback rules.

**Non-Goals:**

- Crop coordinates, new MIME rules, or size-limit changes on the API.
- Baking a transparent circle into the stored webp.
- Rotate, free-form aspect, or reuse of this cropper on message/file uploads.
- Changing room/header/directory avatar display.

## Decisions

### 1. `vue-advanced-cropper` inside a Naive card modal

Add `vue-advanced-cropper` to `@abinest/panel`. Build `AvatarCropDialog` under `apps/panel/src/components/profile/`. The shell is `NModal` `preset="card"` with i18n title, cancel, and confirm — the same overlay pattern as `DirectoryRenameDialog`, but width comes from a scoped class, not an inline style. Import the library stylesheet from the dialog SFC. The crop surface is the only non-Naive widget.

**Why:** Native Vue 3, MIT, first-class `CircleStencil`, canvas export, no owned upload. Cropper.js v2 is fresher but circle is a CSS hack. `vue-avatar-cropper` POSTs itself and fights `authApi` + session cookies.

**Alternative:** Hand-rolled canvas pan/zoom. Rejected; touch and zoom are not worth owning for one dialog.

### 2. Fixed circle; the photo moves

Use `CircleStencil` with a fixed stencil size, no handlers, `movable: false` on the stencil, `image-restriction="stencil"`, and image resize that does not adjust the stencil. No rotate UI.

**Why:** Avatar mental model is Instagram/Slack: the hole stays put, the face slides under it. A draggable stencil feels like an editor.

**Alternative:** Movable/resizable stencil. Rejected; extra chrome, same 1:1 result.

### 3. ProfileView stops uploading on pick

`NUpload` keeps `accept` for jpeg/png/gif/webp and hides the file list. Turn off automatic upload. On a valid `File`, open the dialog with that file. Do not call `uploadAvatar` until confirm. Clear the upload file list after handing the file over so a re-pick of the same path still fires.

Reject empty, non-`File`, or disallowed MIME selections in the page flow without opening the dialog.

**Why:** Today's `custom-request` is the write. The write must start on confirm so the busy control matches panel-feedback.

### 4. Local object URL only for the selected file

Dialog creates `URL.createObjectURL(file)` for `:src`. Revoke on close, file replace, and unmount. The page `NAvatar` still reads `authApi.avatarUrl("sm", stamp)`.

**Why:** Spec forbids blob-fetching stored avatar bytes. The cropper needs a local URL for the file the user just picked.

### 5. Confirm exports 512 jpeg, then existing upload

```mermaid
sequenceDiagram
  participant Page as ProfileView
  participant Pick as NUpload
  participant Dialog as AvatarCropDialog
  participant Cropper as vue-advanced-cropper
  participant Api as authApi.uploadAvatar

  Page->>Pick: choose file
  Pick-->>Page: File jpeg/png/gif/webp
  Page->>Dialog: open with File
  Dialog->>Dialog: createObjectURL
  Dialog->>Cropper: src plus CircleStencil
  alt cancel or dismiss
    Dialog->>Dialog: revoke object URL
    Dialog-->>Page: closed, no write
  else confirm
    Dialog->>Cropper: getResult canvas 512x512
    Cropper-->>Dialog: square canvas
    Dialog->>Dialog: canvas.toBlob image/jpeg
    Dialog->>Api: File avatar.jpg
    Api-->>Dialog: public user or error
    alt success
      Dialog->>Dialog: revoke object URL
      Dialog-->>Page: close, setUser, success toast
    else failure
      Dialog-->>Page: confirm stays busy then error in dialog
    end
  end
```

`getResult` asks for a 512×512 canvas (or the source size if smaller; do not upscale). `toBlob('image/jpeg', 0.92)` becomes `new File([blob], 'avatar.jpg', { type: 'image/jpeg' })`. Confirm is the write control: busy until settle, in-dialog `NText` for `errors.<code>`, success uses the existing `profile.avatarUploaded` toast after close.

**Why:** 512 is above `sm` (256), so server cover only downscales. JPEG stays under the 5 MB API limit and matches photo sources. A baked circular PNG would lock the shape into storage.

**Alternative:** Send crop coordinates and the original file. Rejected; it needs an image-process contract change.

### 6. Operate-mode Naive chrome

No `themeOverrides`. Cropper overlay colors come from scoped classes that follow the active Naive theme tokens already used on the page. Dialog actions are `NButton type="primary"` confirm and quaternary cancel. Cancel is disabled while the write is pending; mask-close is off while pending.

## Risks / Trade-offs

- [Phone EXIF orientation] → If the cropper shows a sideways original, document it and, if needed, normalize with `createImageBitmap` before setting `src`. Do not add a rotate control.
- [Library CSS vs Naive dark] → Keep cropper chrome in scoped semantic classes; verify both themes in the browser.
- [Double encode jpeg → server webp] → Acceptable. 512 jpeg artifacts are invisible at 256/64.
- [Animated GIF] → Canvas export is the first frame; the server already takes the first frame.
- [Inactive `vue-advanced-cropper` release cadence] → Accept for this single dialog; do not wrap it behind an extra abstraction.

## Migration Plan

1. Add the dependency with pnpm in `@abinest/panel` only.
2. Ship the dialog + `ProfileView` intercept together. No API deploy, no migration, no feature flag.
3. Rollback is revert of the panel change; stored avatars stay valid squares.

## Open Questions

None. Export size (512), MIME (jpeg), and fixed-circle interaction are locked above.
