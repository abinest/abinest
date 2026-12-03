# Proposal

## Why

During a call, background noise such as fans, hum and keyboard sounds reaches the other participants.
The panel relies only on the browser's built-in filters (`noiseSuppression` and `voiceIsolation`). Their
quality varies by browser and platform, and users cannot control them. Tracks issue #63.

## What Changes

- The panel processes the outgoing call microphone with RNNoise and an optional noise gate, using
  `@sapphi-red/web-noise-suppressor`. Processing runs in the browser and needs no server or LiveKit Cloud
  feature.
- The call view gets an audio settings control next to the device menu. It opens a popover with:
  - **Noise suppression**: on by default.
  - **Noise gate**: off by default. It only works while noise suppression is on. While noise suppression
    is off, the gate control is disabled and the user's choice is kept.
  - **Gate sensitivity**: Auto (fixed thresholds) by default, or Manual. In Manual the user places a
    threshold on a bar that shows their current voice level, green while it passes the gate. No decibel
    values are shown. The sensitivity choice appears only while the gate runs, and the bar only in Manual.
- The control appears only on the call view while this tab holds the call (calling or live), like the
  device menu. The directory banner and the call bar do not get it. The device menu does not change.
- Every change applies immediately during the call, without reconnecting and without changing the mute
  state.
- While noise suppression is on, the microphone is captured without the browser's `noiseSuppression` and
  `voiceIsolation`, so audio is not denoised twice. While it is off, capture matches today's behavior.
- The choices are stored in this browser and used by the next call. Nothing is sent to the server.
- If the processor cannot start, the call continues with the browser's built-in filters, and the popover
  says noise suppression is not supported in this browser and disables its controls for that call.
- Ending the call releases the microphone after any number of setting changes.
- New text in English and Turkish.
- Database: none.

## Capabilities

### New Capabilities

- `call-audio-processing`: processing of the outgoing call microphone in the panel (noise suppression,
  noise gate and gate sensitivity), the call view's audio settings popover with its level bar, the stored
  choices and the fallback when processing is not available.

### Modified Capabilities

- `call-audio-devices`: the requirement that ending the call releases every microphone it opened now
  also holds after noise processing changes, including a change still in progress when the call ends.

## Impact

- `apps/panel/src/lib/call-media.ts`: capture constraints that follow the noise suppression choice,
  attaching the processor after the microphone is published, and session methods for the new settings.
- A new panel module for the noise processor (its own 48 kHz `AudioContext`, RNNoise, gate and level
  analyser), loaded only when a call starts.
- `apps/panel/src/lib/call-devices.ts` (or a sibling) for the stored choices, `call.store.ts` for state and
  actions, `CallControls.vue` and a new popover component.
- New dependency `@sapphi-red/web-noise-suppressor` (MIT; ships RNNoise under BSD-3-Clause) in
  `apps/panel`.
- `apps/panel` `en` and `tr` locales and panel tests.
- A changeset for `@abinest/panel`.
- No API, contracts, environment, Compose or plugin SDK change. The `abinest/docs` pages that describe calls
  (`guide/concepts.md` and `self-hosting/features/calls.md`) gain noise suppression.
- Out of scope: a gate driven by voice activity, a stronger model such as GTCRN, processing of incoming
  audio, a preferences page for these settings, and a microphone test outside a call.
