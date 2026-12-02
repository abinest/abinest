# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/call-audio-devices` from the current HEAD; verify with `git branch --show-current`

## 1. Call media

- [x] 1.1 Change `requestMicrophone(deviceId?)` in `apps/panel/src/lib/call-media.ts` to capture with `createLocalAudioTrack` (exact then ideal for a stored id, no id otherwise), keep `MicrophoneUnavailableError` for capture failures, and publish the `LocalAudioTrack` as is; update `test/components/call-media.test.ts` (mocked `createLocalAudioTrack`, stored id passed, failure mapped, release stops the track); verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 1.2 Add `switchDevice(kind, deviceId)` to `CallMediaSession`, the `audioOutput` room option, and the `devices`, `activeDevices` and `localMuted` signals (`MediaDevicesChanged`, `ActiveDeviceChanged`, local `TrackMuted`/`TrackUnmuted`, `default`/`communications` filtered out); wrap re-capture failures from `setMuted(false)` and `switchDevice` in `MicrophoneUnavailableError` or a new `AudioDeviceError`; cover each signal, the speaker support check, and both error wraps in `call-media.test.ts`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 2. Store and stored choice

- [ ] 2.1 Add `apps/panel/src/lib/call-devices.ts` that reads, writes and clears the stored microphone and speaker ids with guarded `localStorage` access, with unit tests for read, write, clear and a throwing storage; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [ ] 2.2 In `call.store.ts`, pass the stored ids into `requestMicrophone` and `connectCallMedia`, expose devices, active devices and speaker support, add `selectDevice(kind, id)` that stores only explicit choices (clears on System default) and switches the session, and drive `muted` from `localMuted` with a rollback when unmuting fails; update `test/components/call-store.test.ts` (stored ids used, fallback never stored, system mute shows as muted, failed unmute stays muted); verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Device menu

- [ ] 3.1 Add `CallDeviceMenu.vue` (`NDropdown` with Microphone and Speaker groups, System default entry, check on the active device, numbered name for empty labels, speaker group only when supported, errors through `useCallError`) and render it next to mute in `CallControls.vue` only when `dock` is set; map `AudioDeviceError` in `useCallError`; add the `en` and `tr` locale keys; add component tests for the menu and assert the call bar and directory banner tests show no device control; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 4. Release notes and integration

- [ ] 4.1 Add a `@abinest/panel` minor changeset in `.changeset/` describing microphone and speaker selection on the call screen and the unplug fix; verify the file is listed by `pnpm changeset status`
- [ ] 4.2 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass

## 5. Pull request

- [ ] 5.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #20
