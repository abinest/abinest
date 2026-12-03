# Proposal

## Why

Users cannot share their screen during a call, so they switch to another tool to show what they are
working on. Calls are audio only: the media token allows only the microphone and the panel ignores
every incoming track that is not audio. Tracks issue #22.

## What Changes

- Either participant of an answered call can share their screen from the call view (`/calls/:callId`)
  and stop it again. The Share control is only on the call view, and only while this tab holds the
  live call.
- The other participant sees the whole shared screen on the call view, large and not cropped, with a
  row of small participant tiles below it that keep the speaking and muted indicators. Full screen is
  offered where the browser supports it and shows only the shared screen.
- The sharer keeps the normal tiles with a sharing status and a Stop control. They see no preview of
  their own screen.
- Both participants can share at the same time. Each then sees the other's screen, with their own
  sharing status and Stop control.
- Stopping from the browser's own control updates the panel. When sharing stops, the call view returns
  to its voice layout and the call continues. Ending the call stops the capture.
- Away from the call view, the call bar and the directory banner show that the other participant is
  sharing, and tell the sharer that their own screen is being shared. A new share does not navigate to
  the call view, and there is no floating video.
- Audio of a shared browser tab is included where the browser supports it. System audio is never
  offered and the panel's own tab is never offered for capture, so the other participant's voice
  cannot reach the shared audio and echo back. Mute keeps affecting only the microphone.
- Browsers that cannot capture the screen show no Share control and can still watch.
- The media token also allows publishing screen share video and screen share audio.
- New text in English and Turkish.
- Database: none. No endpoint, contract or realtime event changes: sharing state comes from the media
  server, so a tab or device that does not hold the call's media does not see the share.

## Capabilities

### New Capabilities

- `call-screen-share`: starting, stopping, showing and indicating a screen share during a voice call
  in the panel, and which capture options it uses.

### Modified Capabilities

- `voice-calls`: the media connection requirement changes from audio-only publishing to microphone,
  screen share and screen share audio publishing. The call bar, directory banner and call view
  requirements keep their text; `call-screen-share` adds to them.

## Impact

- `apps/api/src/calls/livekit.client.ts` token grant and its test.
- `apps/panel/src/lib/call-media.ts`: screen share start and stop, remote screen video, sharing
  signals, capture cleanup.
- `apps/panel/src/stores/call.store.ts`, `CallView.vue`, `CallControls.vue`, `CallBar.vue`,
  `DirectoryCallBanner.vue`, `CallIdentity.vue`, a new screen stage component, panel tests.
- `apps/panel` `en` and `tr` locales.
- A changeset for `@abinest/api` and `@abinest/panel`.
- `abinest/docs`: the self-hosting calls page needs a check for screen share bandwidth through the
  media server and for browser support. No environment, Compose or Swarm file changes.
- Out of scope: camera video, group calls, recording, remote control, a floating video preview, and
  showing the share on a tab or device that does not hold the call.
