# Proposal

## Why

Users cannot turn on their camera during a call, so they cannot see each other. The media token does
not allow camera video, and the panel shows no camera track. Tracks issue #27.

## What Changes

- Either participant of an answered call can turn their camera on and off from the call view
  (`/calls/:callId`). The camera is off when every call starts, including one accepted with
  End & accept.
- Camera access is requested the first time the user turns the camera on. If it is denied or
  unavailable, an error is shown and the call continues with audio.
- On a tile with video, the video takes the avatar's place. It shows the whole frame without
  cropping, also for portrait video from phones. The caption, the speaking indicator and the muted
  badge stay where they are. A tile without video shows the avatar. The user's own video is
  mirrored; the other participant's video is not.
- While a screen is shared, the small tiles below it keep the avatar.
- Leaving the call view keeps the camera on. While it is on, the call bar and the directory banner
  show a control that only turns it off, and that control is hidden while the camera is off. There
  is no floating video and no mark for the other participant's camera away from the call view.
- Turning the camera off, ending the call for any reason, and leaving the page all stop the camera,
  so the browser's camera indicator turns off.
- The media token also allows publishing camera video. Data publishing stays disallowed.
- New text in English and Turkish.
- Database: none. No endpoint, contract or realtime event changes: camera state comes from the media
  server, so a tab or device that does not hold the call's media shows no video.

## Capabilities

### New Capabilities

- `call-camera`: turning the camera on and off during a voice call in the panel, showing camera
  video in the participant tiles, the camera control away from the call view, and releasing the
  camera.

### Modified Capabilities

- `voice-calls`: the media connection requirement allows publishing camera video, and its
  "No camera" scenario is replaced.
- `call-view`: the participant tile requirement shows the participant's video in place of the
  avatar while their camera is on.

## Impact

- `apps/api/src/calls/livekit.client.ts` token grant and its test.
- `apps/panel/src/lib/call-media.ts`: camera capture, publish, on/off, local and remote camera
  streams in the signals, camera cleanup, a camera error.
- `apps/panel/src/stores/call.store.ts`, `CallView.vue`, `CallTile.vue`, `CallControls.vue`,
  `useCallError.ts`, panel tests.
- `apps/panel` `en` and `tr` locales.
- A changeset for `@abinest/api` and `@abinest/panel`.
- `abinest/docs`: `self-hosting/features/calls.md` gets camera bandwidth and browser notes. No
  environment, Compose or Swarm file changes.
- A call already running during the upgrade keeps its audio-only token: turning the camera on in it
  shows the camera error and the call continues.
- Out of scope: camera selection including front and rear cameras, background effects, group calls,
  recording, a floating video preview, and video on a tab or device that does not hold the call.
