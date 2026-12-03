# Tasks

## 0. Branch

- [x] 0.1 Create git branch `feat/call-noise-suppression` from the latest `origin/main`; verify with `git branch --show-current`

## 1. Dependency

- [x] 1.1 Add `@sapphi-red/web-noise-suppressor` to `@abinest/panel` with `pnpm --filter @abinest/panel add`, and check that Vite resolves its `?url` worklet and wasm exports; verify with `pnpm exec turbo run typecheck build --filter=@abinest/panel` and that the built assets include `rnnoise.wasm`, `rnnoise_simd.wasm` and both worklet files outside the main chunk

## 2. Stored settings

- [x] 2.1 Add `readCallAudioSettings()` and `writeCallAudioSettings()` to `apps/panel/src/lib/call-devices.ts` over the `abinest.call.audioProcessing` key, parsed field by field with a local Zod schema (defaults: suppression on, gate off, Auto, no level) and guarded storage access; extend `test/components/call-devices.test.ts` for defaults, a round trip, a corrupt value, a partly valid value and a throwing storage; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 3. Noise processor

- [x] 3.1 Add `apps/panel/src/lib/call-noise.ts` with the threshold mapping (0-100 to -80..-20 dB, Auto at 50, close 6 dB below, hold 250 ms) and a LiveKit audio `TrackProcessor` that owns a 48 kHz `AudioContext`, builds `source -> RNNoise -> [gate] -> destination` with an analyser after RNNoise, rejects `init` when the context is not running or any step throws, rebuilds the source and gate on `restart`, rewires on `configure`, reads the level, and tears down idempotently; add `test/components/call-noise.test.ts` with a mocked Web Audio graph covering the mapping, gate rewiring, a threshold change rebuilding the gate, restart keeping `processedTrack`, init failure and double `destroy`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 4. Call media

- [x] 4.1 In `call-media.ts`, make `requestMicrophone(deviceId, noiseSuppression)` capture with the constraints table from design.md, start the processor asset prefetch alongside `room.connect`, attach the processor after `publishTrack` with `configure` from the stored settings, and on failure restart with the off constraints and report `processing: "unavailable"`; add the `processing` signal; update `test/components/call-media.test.ts` for both constraint sets, attach after publish, and the fallback on init failure; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`
- [x] 4.2 Add `setAudioProcessing(settings)` and `readInputLevel()` to `CallMediaSession`: suppression changes restart with the active `deviceId` and attach or stop the processor in the order in design.md, gate and threshold changes only call `configure`, a microphone that does not reopen restores the previous constraints and throws `AudioDeviceError`, a processor that dies mid-call falls back and reports `unavailable`, later changes are ignored once unavailable, and microphone switches and processing changes share one queue inside `whileOpen`; cover each path, a change racing a switch, and release after the call ends mid-change in `call-media.test.ts`; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 5. Store

- [x] 5.1 In `call.store.ts`, hold `audioSettings` (read at store creation), `audioSettingsChanging` and the `processing` signal; pass the settings into `requestMicrophone` and `connectCallMedia`; add `updateAudioSettings(patch)` that applies through the held session, writes storage after success, reverts on error, and only stores while no session is held; update `test/components/call-store.test.ts` for stored settings used by the next call, the revert on error, mute unchanged by a change, and nothing stored for an ignored change after unavailable; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 6. Audio settings popover

- [x] 6.1 Add `CallAudioSettings.vue` (an `NButton` trigger opening the panel's own non-Naive popover: switches for suppression and gate, Auto/Manual segments, and `CallGateTrack.vue` with the level and threshold on one track; apply on drag end and 250 ms after the last keyboard step; the not-supported note with every control disabled; controls held while a change is in flight; errors through `useCallError`) and render it next to `CallDeviceMenu` in `CallControls.vue` only when `dock` is set; add the `en` and `tr` locale keys; add `test/components/call-audio-settings.test.ts` (defaults, gate disabled while suppression is off and restored after, sensitivity shown only with the gate and the bar only in Manual, Manual applies once per drag, level state against the threshold, not-supported state, no decibel text, closing) and assert in the call bar and directory banner tests that no audio settings control is shown; verify with `pnpm exec turbo run lint typecheck test --filter=@abinest/panel`

## 7. Release notes and integration

- [x] 7.1 Add a `@abinest/panel` minor changeset in `.changeset/` describing noise suppression, the noise gate with Auto or Manual sensitivity, and where to find them on the call screen; verify the file is listed by `pnpm changeset status`
- [x] 7.2 Run `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm exec turbo run lint`; verify all pass

## 8. Pull request

- [ ] 8.1 Commit the remaining work, push the branch, and open a pull request against `main` that closes #63
