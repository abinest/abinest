# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/call-camera` from the latest `origin/main`; verify with `git branch --show-current`

## 1. Token grant

- [x] 1.1 Add `TrackSource.CAMERA` to `canPublishSources` in `apps/api/src/calls/livekit.client.ts` (D1), keeping `canPublishData: false`, and change the grant test in `apps/api/test/calls/livekit.client.spec.ts` to expect `["microphone", "camera", "screen_share", "screen_share_audio"]` and no data publishing; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 2. Call media

- [x] 2.1 In `apps/panel/src/lib/call-media.ts`, add `cameras: ReadonlyMap<string, MediaStream>` and `localCamera: boolean` to `CallMediaSignals` and `IDLE_CALL_SIGNALS`. Follow D3 for the remote side: add the participant's stream on `TrackSubscribed` with source `Camera` unless the publication is muted, remove and re-add it on `TrackMuted`/`TrackUnmuted`, and remove it on `TrackUnsubscribed` and `ParticipantDisconnected`. Keep `remoteMuted` and `localMuted` bound to the microphone source. Cover a subscribed camera, one subscribed while muted, mute and unmute, unsubscribe, a leaving participant and mute isolation in `test/components/call-media.test.ts`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 2.2 Add `setCamera(on)` to `CallMediaSession` and a `CameraError` (D2, D4). The first "on" creates the track with `createLocalVideoTrack`, keeps the reference and publishes it with source `Camera`. A refused publish unpublishes, stops and drops the track. Later "on"s call `unmute()` and "off" calls `mute()`. Report `localCamera` and the user's own stream from `LocalTrackPublished`, `TrackUnmuted`, `TrackMuted` and `LocalTrackUnpublished` for the local camera, building a new `MediaStream` each time it turns on. Wrap every "on" failure (denied, no device, refused publish, failed unmute) in `CameraError`, and ignore "off" failures. Test the first on, off then on reusing one publication with a new stream, a LiveKit mute after a lost device showing off, each wrapped failure leaving the camera off, and a refused publish leaving nothing captured; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 2.3 Stop the camera track in `cleanUp()` whether it is published, publishing or muted, and stop without publishing a track that `createLocalVideoTrack` returns after the session closed (D5). Test that hang-up, a dropped connection, access granted after the call ended and a hang-up during publishing all stop the camera; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Store

- [x] 3.1 In `apps/panel/src/stores/call.store.ts`, expose `cameraOn` and `cameras` from the signals and add `setCamera(on)` with a per-session `cameraChanging` flag that keeps the control busy and ignores a second press (D6). Map `CameraError` to `calls.camera.failed` in `useCallError.ts`, and add `calls.camera` keys (`turnOn`, `turnOff`, `video`, `failed`) to `en.ts` and `tr.ts`. Extend `test/components/call-store.test.ts` (setCamera forwarded, double press ignored, a new call starts with the camera off after End & accept, signals reset after release) and `test/components/use-call-error.test.ts`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 4. Call view

- [x] 4.1 Add `stream` and `mirrored` props to `CallTile.vue` (D7): with a stream, `.call-tile-face` shows a muted autoplay playsinline `<video>` with `srcObject` set through a ref, `object-fit: contain`, an accessible label from `calls.camera.video`, and `scaleX(-1)` when mirrored. The speaking outline, the muted badge and the caption stay. Without a stream, it shows the avatar. Extend `test/components/call-tile.test.ts` with the stream binding, the label, mirrored only when asked, the muted badge and speaking class with video, and the avatar without a stream; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 4.2 In `CallView.vue`, pass each full-size tile its stream from `calls.cameras` while the call is held and no shared screen is shown, and `mirrored` for the user's own tile; compact tiles get no stream. In `CallControls.vue`, add the camera control after the device menu in the dock while phase is `in-call`, disabled while joining or changing, named and styled by state (D8), with errors through `useCallError`. Extend `test/components/call-view.test.ts` with no camera control while calling or held elsewhere, on and off from the dock, the error leaving the call live, video on full-size tiles only, mirroring only on the user's own tile, avatars under a shared screen and video back after the share ends; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 5. Camera control away from the call view

- [x] 5.1 In `CallControls.vue` without `dock`, show the camera-off control only while `calls.cameraOn`, calling only `setCamera(false)` (D8). Extend `test/components/call-bar.test.ts` and `test/components/directory-call-banner.test.ts` with the control while the camera is on, none while it is off, turning it off hiding it, no control and no navigation when the peer turns the camera on, and nothing for a call held elsewhere; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 6. Release notes, docs and integration

- [x] 6.1 Add a changeset in `.changeset/` for `@abinest/api` and `@abinest/panel` describing turning the camera on during a call; verify the file is listed by `pnpm changeset status`
- [x] 6.2 In `abinest/docs`, add a "Camera" section to `self-hosting/features/calls.md` next to "Screen sharing": no configuration, about 2.3 Mbit/s per sender to LiveKit and at most about 1.7 Mbit/s to the viewer, doubled when both have the camera on and added to any screen share, and calls running during the upgrade cannot turn the camera on. When the docs repo is not available, list the edits in the PR description; verify the page or the PR description names them
- [x] 6.3 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass

## 7. Pull request

- [ ] 7.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #27
