# Design

## Context

See proposal.md for motivation and specs for the required behavior.

- The API issues one LiveKit token per start or accept (`livekit.client.ts`) with
  `canPublishSources: [MICROPHONE]`. LiveKit enforces this list on publish.
- `apps/panel/src/lib/call-media.ts` is the only module that imports `livekit-client`, and it loads
  that library lazily. It reports state to the store as an immutable `CallMediaSignals` snapshot
  through `onSignals`, and exposes actions through `CallMediaSession`. Every incoming audio track is
  attached to a detached `<audio>` element in `document.body`. Every other track kind is ignored.
- `call.store.ts` keeps the session private and exposes `signals`. `CallView.vue` shows tiles and the
  dock (`CallControls` with `dock`). `CallBar.vue` and `DirectoryCallBanner.vue` show the held call
  through `CallIdentity.vue`. Controls that exist only on the call view are gated on `dock`, as
  `CallDeviceMenu` is.
- livekit-client 2.25.0: in its normal path, `setScreenShareEnabled(true, options)` reaches
  `getDisplayMedia` synchronously in the same call (no await before it). When the captured video
  track ends, for example from the browser's own "Stop sharing" bar, LiveKit unpublishes it and emits
  `LocalTrackUnpublished`. A tab capture with audio yields a second track with source
  `ScreenShareAudio`. The default resolution is 1080p at 30 fps.

## Goals / Non-Goals

**Goals:**
- Keep LiveKit behind `call-media.ts`: components receive plain data and web platform objects only.
- Keep the user action and `getDisplayMedia` in one synchronous chain, as Safari requires.
- Release the capture on every path that ends the call media, as the microphone is released today.

**Non-Goals:**
- Tuning video encoding, simulcast or adaptive stream. LiveKit defaults are kept.
- Any API surface besides the token grant.

## Decisions

### D1. Token grant adds the two screen share sources

`canPublishSources` becomes `[MICROPHONE, SCREEN_SHARE, SCREEN_SHARE_AUDIO]`. `CAMERA` stays out, so
the media server keeps refusing camera tracks. The test that pins the grant changes with it.

### D2. LiveKit creates the screen tracks

The session gets `startScreenShare()` and `stopScreenShare()`, which call
`room.localParticipant.setScreenShareEnabled(true | false, options)`. Options:

```ts
{ audio: true, selfBrowserSurface: "exclude", systemAudio: "exclude", suppressLocalAudioPlayback: false }
```

- `selfBrowserSurface: "exclude"` keeps the panel tab out of the picker. Capturing it would mirror the
  call view and, with tab audio, send the other participant's voice back to them.
- `systemAudio: "exclude"` removes the other echo path: system loopback contains the call audio the
  panel plays. The alternative, offering system audio with the `restrictOwnAudio` constraint, works
  only in recent Chromium and needs a support check and manual echo testing. It can be added later
  without changing this design.
- `suppressLocalAudioPlayback: false` keeps the shared tab audible to the sharer.

Alternative rejected: calling `getDisplayMedia` ourselves and publishing the tracks, as the microphone
was published before #20. LiveKit already pairs the audio track, unpublishes on track end and stops
tracks it created on unpublish. Doing it ourselves would duplicate that and add ways to leak a capture.

### D3. The user action reaches `getDisplayMedia` without an await

`CallControls` → `calls.startScreenShare()` → `session.startScreenShare()` →
`setScreenShareEnabled`. Each step calls the next before its first `await`. `whileOpen` already
satisfies this: an async function runs synchronously until its first `await`. No step may load a
module, read devices or wait for a pending action first. A store flag `screenShareStarting` makes a
second click a no-op while the picker is open. A panel test pins this chain by asserting that
`setScreenShareEnabled` was called before the click handler's promise yields.

### D4. Dismissing the picker is not an error

A `DOMException` named `NotAllowedError` from the start resolves silently. Any other failure is
wrapped in a new `ScreenShareError`, which `useCallError` maps to `calls.screen.failed`. Chromium also
reports an operating-system permission denial as `NotAllowedError`. That case stays silent too:
the panel cannot tell it apart from a dismissal (see Risks).

### D5. Signals carry the remote screen as a `MediaStream`

`CallMediaSignals` gains:

```ts
remoteScreen: { userId: string; stream: MediaStream } | null;
localSharing: boolean;
```

On `TrackSubscribed` with source `ScreenShare`, `call-media.ts` reports
`new MediaStream([track.mediaStreamTrack])` with the participant identity. It clears that on
`TrackUnsubscribed` of that track and on `ParticipantDisconnected`. `localSharing` follows
`LocalTrackPublished` and `LocalTrackUnpublished` for source `ScreenShare`, so the browser's own stop
control and the panel's Stop control go through the same path. A 1:1 call has one remote participant,
so one remote screen is enough. The type does not allow more.

Remote `ScreenShareAudio` is audio kind and already goes through the existing `<audio>` player path,
including the chosen speaker. Remote mute stays bound to the `Microphone` source only, which the
existing handlers already check.

Alternative rejected: a session method `attachScreen(element)` that uses `track.attach()`. It would
need the store to expose the session and the component to re-attach on each new share. With adaptive
stream off, `attach()` brings no layer selection benefit. A `MediaStream` is a web platform object,
not a LiveKit one, so the boundary holds.

### D6. Capture is stopped on every end path

`cleanUp()` stops the tracks of the local `ScreenShare` and `ScreenShareAudio` publications before it
releases the microphone. `onDropped` reaches `cleanUp()` without `room.disconnect()`, so LiveKit's own
stop-on-unpublish is not relied on. A start that settles after the session closed (picker still open
when the call ends) stops any screen tracks it produced, mirroring `releaseIfClosed`.

### D7. Browser support is a plain check

`supportsScreenShare()` in `call-media.ts` returns whether `navigator.mediaDevices.getDisplayMedia`
is a function. It does not load `livekit-client`. Phone browsers without it get no Share control.
Viewing needs nothing extra.

### D8. Call view layout

```
  voice / sharer only                  remote screen present (viewer, or both sharing)
  +-------------------------------+    +-------------------------------+
  | header                        |    | header                        |
  +-------------------------------+    +-------------------------------+
  | [ tile ]        [ tile ]      |    | +---------------------------+ |
  |                               |    | |  CallScreenStage          | |
  |                               |    | |  <video> object-fit:      | |
  |                               |    | |  contain        [ full ]  | |
  |                               |    | +---------------------------+ |
  |                               |    |     (Ada)  (Bora)  compact row|
  | "You are sharing your screen" |    | "You are sharing" (if sharing)|
  +-------------------------------+    +-------------------------------+
  | mute  devices  share/stop  end|    | mute  devices  share/stop  end|
  +-------------------------------+    +-------------------------------+
```

- The compact tile row sits below the stage, centred, and never overlays it. In the usual layout
  the call view's stage area is wider than 16:9 is tall, so a 16:9 screen is width-limited and
  the row takes height that would stay empty anyway. A side rail would shrink the screen by about a
  tenth, a corner overlay would cover shared content, and avatars in the header would make the
  speaking ring too small to notice.
- New `CallScreenStage.vue` takes the stream and the sharer's label. It sets `srcObject` on a
  `<video muted autoplay playsinline>` through a template ref, because `srcObject` is not an
  attribute. The element is muted because shared audio plays through the existing audio players.
  `object-fit: contain` keeps the whole screen visible.
- Full screen uses `requestFullscreen()` on the stage element, which holds only the video and its
  full screen control, so full screen shows no tiles. The control is shown only when
  `document.fullscreenEnabled` is true, which excludes iPhone Safari.
- `CallTile` gets a `compact` prop: smaller avatar, same speaking and muted indicators.
- `CallControls` shows the Share or Stop control when `dock`, the phase is `in-call` and
  `supportsScreenShare()`. Share stays enabled while `remoteScreen` is set. `remoteScreen` and
  `localSharing` are independent, so both sharing needs no extra state: the view shows the stage
  for the remote screen and the sharing line for the local one.
- `CallIdentity` gets a `sharing` prop that adds a screen icon with an accessible label naming the
  sharer. `CallBar` and `DirectoryCallBanner` pass `signals.remoteScreen !== null`. Both components
  already hide the held call on its own call view.

### D9. Flow

```mermaid
sequenceDiagram
  participant U as Ada (click)
  participant C as CallControls
  participant S as call.store
  participant M as call-media.ts
  participant L as LiveKit room
  participant B as Bora call-media.ts
  participant V as Bora CallView

  U->>C: Share
  C->>S: startScreenShare()
  S->>M: session.startScreenShare()
  M->>L: setScreenShareEnabled(true, options)
  L->>L: getDisplayMedia (same task)
  L-->>M: LocalTrackPublished(ScreenShare)
  M-->>S: signals.localSharing = true
  L-->>B: TrackSubscribed(ScreenShare)
  B-->>V: signals.remoteScreen = {userId, MediaStream}
  Note over L: browser "Stop sharing" or Stop
  L-->>M: LocalTrackUnpublished(ScreenShare)
  M-->>S: signals.localSharing = false
  L-->>B: TrackUnsubscribed(ScreenShare)
  B-->>V: signals.remoteScreen = null
```

## Risks / Trade-offs

- [A 1080p30 share adds a few Mbit/s per direction through the media server, and TURN is off] →
  The docs check in tasks covers bandwidth and the UDP/TCP ports. LiveKit's default resolution cap
  stays in place.
- [Safari's user-gesture rule is untested] → D3 keeps the chain synchronous and a test pins it.
  Manual check in Safari before release.
- [An operating-system denial on macOS looks like a dismissed picker and shows no error] → Accepted.
  The browser's own permission prompt explains it, and the user can try again.
- [Firefox ignores `selfBrowserSurface`, so a user can pick the window that shows the panel] → Firefox
  captures no audio, so there is no echo. Only the video mirrors. Accepted.
- [Whole screen sharing never carries application sound] → Accepted trade-off of D2.
  `restrictOwnAudio` is the later upgrade path.
- [A rolling deploy can pair a new panel with an old API token] → Publishing is refused, and the user
  sees the screen share error while the call continues. It clears once the API is updated.

## Migration Plan

No data or configuration migration. API and panel ship in the same release. Rollback is a code
revert: old tokens and panels stay audio-only.
