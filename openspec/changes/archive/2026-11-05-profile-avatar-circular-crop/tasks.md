# Tasks

## 1. Dependency

- [x] 1.1 Add `vue-advanced-cropper` to `@abinest/panel` with pnpm (do not hand-edit the version) and verify `apps/panel/package.json` plus the lockfile list it

## 2. Copy

- [x] 2.1 Add TR/EN `profile.cropTitle`, `profile.cropConfirm`, and `profile.cropInvalid` (and reuse `common.cancel`) and verify both locale files expose the same keys

## 3. Crop dialog

- [x] 3.1 Using the Impeccable workflow on `apps/panel/src/components/profile/AvatarCropDialog.vue`, add an `NModal` card with a scoped width class, `CircleStencil` cropper (fixed circle, pan/zoom image, no rotate), library CSS import, and object-URL create/revoke on open/close/unmount; verify cancel/dismiss closes without emitting a file
- [x] 3.2 On confirm, export a square jpeg (`getResult` 512×512 without upscaling, `toBlob('image/jpeg', 0.92)` → `File` named `avatar.jpg`) and verify the emitted file is `image/jpeg` and square
- [x] 3.3 While the parent write is pending, busy the confirm button, disable cancel and mask-close, and show `errors.<code>` as `NText` in the dialog; verify a failed upload keeps the dialog open and a success path can close it

## 4. Profile page

- [x] 4.1 In `ProfileView`, stop `NUpload` from uploading on pick (`default-upload` off, no `custom-request` write), open `AvatarCropDialog` for a valid jpeg/png/gif/webp `File`, reject other selections with `profile.cropInvalid` in the page flow, and verify choosing a file does not call `authApi.uploadAvatar`
- [x] 4.2 On crop confirm, call the existing `uploadAvatar` mutation, `setUser` + `profile.avatarUploaded` on success, and pass the error into the dialog; verify cancel leaves the stored `NAvatar` `src` on `GET /auth/me/avatar` and a successful confirm updates that cache-bust URL

## 5. Verify

- [x] 5.1 Run `pnpm lint`, `pnpm typecheck`, and `pnpm test` for the panel workspace and verify they pass
- [ ] 5.2 In the browser, crop and save an avatar on `/profile` in light and dark, confirm pan/zoom, cancel, and a failed write; verify the saved face matches the circle and other avatar surfaces still show the cookie URL
