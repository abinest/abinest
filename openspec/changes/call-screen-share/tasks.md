# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/call-screen-share` from the current HEAD; verify with `git branch --show-current`

## 1. Token grant

- [x] 1.1 Add `TrackSource.SCREEN_SHARE` and `TrackSource.SCREEN_SHARE_AUDIO` to `canPublishSources` in `apps/api/src/calls/livekit.client.ts`, and change the grant test in `apps/api/test/calls/livekit.client.spec.ts` to expect `["microphone", "screen_share", "screen_share_audio"]` and no camera; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/api`

## 2. Call media

- [x] 2.1 In `apps/panel/src/lib/call-media.ts`, add `remoteScreen` and `localSharing` to `CallMediaSignals` and `IDLE_CALL_SIGNALS`. Report the remote `ScreenShare` track as a `MediaStream` with the sharer's identity, and clear it on `TrackUnsubscribed` and `ParticipantDisconnected`. Follow `LocalTrackPublished`/`LocalTrackUnpublished` for `localSharing`. Keep remote `ScreenShareAudio` on the existing audio player path, and keep remote mute bound to the microphone source. Cover each signal, the audio path and mute isolation in `test/components/call-media.test.ts`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 2.2 Add `startScreenShare()` and `stopScreenShare()` to `CallMediaSession`. Start calls `createLocalScreenTracks` with the D2 options through `whileOpen` with no earlier await, then publishes each track; a failed publish unpublishes and stops them all. Stop calls `setScreenShareEnabled(false)`. Resolve silently on `NotAllowedError`, and wrap other failures in a new `ScreenShareError`. Add `supportsScreenShare()`. Test the exact options, a synchronous call before the first await, both tracks published, a dismissed picker, a wrapped capture failure, a failed publish leaving nothing captured, stop and the support check; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 2.3 Stop every screen track the session created in `cleanUp()`. Stop and do not publish a capture picked after the session closed, and report no error for a start that fails after it closed. Test that hang-up, a dropped connection, a late pick and a hang-up during publishing all stop the tracks; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Store

- [x] 3.1 In `apps/panel/src/stores/call.store.ts`, add `startScreenShare()` and `stopScreenShare()`, which call the session without an earlier await, a `screenShareStarting` flag that makes a second start a no-op and is cleared when the media is released, and `sharing` and `remoteScreen` derived from signals. Map `ScreenShareError` to `calls.screen.failed` in `useCallError`. Update `test/components/call-store.test.ts` (start forwarded in the same tick, double start ignored, a new call can share while an old start is pending, signals reset after release); verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 4. Call view

- [x] 4.1 Add `CallScreenStage.vue` (muted autoplay playsinline `<video>` with `srcObject` set through a ref, `object-fit: contain`, accessible label naming the sharer, full screen control only when `document.fullscreenEnabled`, `requestFullscreen()` on the stage so tiles stay out), and a `compact` prop on `CallTile.vue`. Add component tests for the stream binding, the label, the full screen control's presence and absence, and full screen requested on the stage element; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 4.2 In `CallView.vue`, show the stage with a row of compact tiles below it while `remoteScreen` is set, and show a sharing line while `sharing`, announced through the view's existing live region. In `CallControls.vue`, show Share or Stop when `dock`, phase `in-call` and `supportsScreenShare()`, and route errors through `useCallError`. Add the `en` and `tr` keys under `calls.screen`. Extend `test/components/call-view.test.ts` with Share only when live, hidden when unsupported, enabled while the peer shares, Stop and status while sharing, no preview for the sharer, tiles below the stage, voice layout after stop, and both sharing with one stopping; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 5. Indicator away from the call view

- [x] 5.1 Add a `sharing` prop to `CallIdentity.vue` (screen icon with an accessible label naming the sharer), and pass it from `CallBar.vue` and `DirectoryCallBanner.vue` when the held call has a remote screen. Extend `call-bar.test.ts` and `directory-call-banner.test.ts` with an indicator while the peer shares, no Share control, no navigation on a new share, and nothing for a call held elsewhere; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

- [x] 5.2 Show the sharer's own share in the call bar and the directory banner as a worded warning tag, distinct from the peer indicator, described to the open-call button, and gone when the share stops. Add the `en` and `tr` keys. Extend both component tests with own share only, both sharing and stop; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 6. Release notes, docs and integration

- [x] 6.1 Add a changeset in `.changeset/` for `@abinest/api` and `@abinest/panel` describing screen sharing during a call and the audio rules; verify the file is listed by `pnpm changeset status`
- [x] 6.2 Check the self-hosting calls page in `abinest/docs` for screen share bandwidth through the media server, the media ports and browser support (no capture on phone browsers, no system audio). Update it, or list the needed edits in the PR description when the docs repo is not available; verify the page or the PR description names them
- [x] 6.3 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass
- [x] 6.4 Manual check (not by an agent) with two browsers: share a tab with sound, a window and the whole screen in Chrome; stop from the browser bar; hang up while sharing; start a share in Safari; watch from a phone. Verify each matches the `call-screen-share` scenarios, and record the result in the PR description

## 7. Pull request

- [x] 7.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #22
