# Proposal

## Why

Users cannot pick the microphone or speaker for a voice call: the panel always uses the browser's
default devices. The microphone track is also captured by the panel and handed to LiveKit as a
user-provided track. When the active microphone is unplugged, LiveKit mutes that track without telling
the panel, so the mute button shows the microphone as on and toggling mute does not bring the audio
back. Tracks issue #20.

## What Changes

- The call view gets a device menu next to mute, with Microphone and Speaker sections. It appears
  only on the call view, while this tab holds the call (calling or live). The directory banner and the
  call bar do not get it.
- Choosing a device applies during the call without leaving it, including while muted.
- The Speaker section appears only in browsers that can route audio output (`setSinkId`).
- The chosen devices are remembered in this browser and used for the next call. When a remembered
  device is no longer present, the system default is used.
- The microphone track is created and managed by LiveKit instead of being captured by the panel. When
  the active microphone disappears, LiveKit moves to another device, and the mute button follows the
  real state of the published track.
- The browser's microphone indicator turns off after hang-up, including after switching devices.
- New text in English and Turkish.
- Database: none.

## Capabilities

### New Capabilities

- `call-audio-devices`: choosing, remembering and recovering the microphone and speaker used by a voice
  call in the panel, and keeping the mute control in step with the published microphone.

### Modified Capabilities

None. The microphone-first rule in `voice-calls` and the call view states in `call-view` keep their
requirements; the new capability adds to them.

## Impact

- `apps/panel/src/lib/call-media.ts`: microphone capture through LiveKit, device switching, device and
  local mute signals.
- `apps/panel/src/stores/call.store.ts`: selected devices, device lists, mute driven by the track.
- `apps/panel/src/components/call/CallControls.vue` and a new device menu component on the call view.
- `apps/panel` `en` and `tr` locales and panel tests.
- A changeset for `@abinest/panel`.
- No API, contracts, environment, Compose or plugin SDK change, so no `abinest/docs` page changes.
- Out of scope: pre-call device setup and testing, camera, and the output device for ringtones and
  notification sounds.
