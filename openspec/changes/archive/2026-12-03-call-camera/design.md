# Design

## Context

See proposal.md for motivation and specs for the required behavior.

- The API issues one LiveKit token per start or accept (`livekit.client.ts`) with
  `canPublishSources: [MICROPHONE, SCREEN_SHARE, SCREEN_SHARE_AUDIO]`. LiveKit enforces this list on
  publish. `apps/api/test/calls/livekit.client.spec.ts` pins the grant.
- `apps/panel/src/lib/call-media.ts` is the only module that imports `livekit-client`. It reports
  state as an immutable `CallMediaSignals` snapshot and exposes actions through `CallMediaSession`.
  The remote screen already reaches components as `{ userId, stream: MediaStream }`. Incoming video
  other than the screen share is ignored.
- `call.store.ts` keeps the session private. `releaseMedia()` resets `signals` to
  `IDLE_CALL_SIGNALS` whenever a call's media ends, so every new call starts from idle signals.
- `CallView.vue` builds the tiles from the participant list and passes `compact` tiles to the row
  under a shared screen. `CallTile.vue` shows a 112px (40px compact) `PersonAvatar` inside
  `.call-tile-face`, which carries the speaking `outline` and the absolute-positioned muted badge.
- `CallControls.vue` renders the dock on the call view (`dock`), and mute plus hang-up in the call
  bar and the directory banner (`block` in the banner).
- livekit-client 2.25.0 (read from the installed source):
  - `createLocalVideoTrack(options)` creates the track with `userProvidedTrack: false` and source
    `Camera`, with 720p capture by default.
  - `LocalVideoTrack.mute()` on such a track calls `mediaStreamTrack.stop()`, which turns the
    browser's camera indicator off. `unmute()` calls `restart()`, which opens the camera again with
    `getUserMedia` and **replaces** `mediaStreamTrack`.
  - When a non-user-provided camera ends by itself, `LocalParticipant.handleTrackEnded` tries to
    reopen it; when that fails, the track ends up muted.
  - `setCameraEnabled(true)` hands the track over only after publishing. On a disconnected room the
    publish waits 15 seconds before it stops the track.
  - Camera publish defaults are simulcast with 180p, 360p and 720p layers. The room is created
    without adaptive stream or dynacast, so a subscriber receives the top layer.

## Goals / Non-Goals

**Goals:**
- Keep LiveKit behind `call-media.ts`: components receive `MediaStream` and plain data only.
- Stop the camera device on every off and every end path, like the microphone and the screen share.
- Derive "camera on" from one rule on both sides, so self-healing by LiveKit and the panel's own
  toggle cannot disagree.

**Non-Goals:**
- Camera selection, resolution or encoding tuning. LiveKit defaults are kept.
- Reusing one video component for the screen stage and the tile. The stage keeps its own element.

## Decisions

### D1. Token grant adds `CAMERA`

`canPublishSources` becomes `[MICROPHONE, CAMERA, SCREEN_SHARE, SCREEN_SHARE_AUDIO]`.
`canPublishData` stays `false`. The spec test changes with it.

### D2. LiveKit creates the camera track, the session owns it, mute is "off"

The session gets `setCamera(on: boolean)` and keeps one `cameraTrack: LocalVideoTrack | undefined`.

- **On, no track yet:** `createLocalVideoTrack()`, store the reference, and if the session closed
  meanwhile stop it and return. Otherwise `publishTrack(track, { source: Camera })`. If the publish
  fails (an old token, a refused grant), unpublish, stop, drop the reference and throw.
- **On, track exists:** `cameraTrack.unmute()`. LiveKit reopens the device.
- **Off:** `cameraTrack.mute()`. LiveKit stops the device. The publication stays, so the next "on"
  needs no renegotiation.

Alternatives rejected:
- `setCameraEnabled`: it gives no reference until the publish has finished, so access granted after
  the call ended keeps the camera on for up to 15 seconds. This is the same reason the screen share
  does not use `setScreenShareEnabled`.
- Capturing with `getUserMedia` ourselves: LiveKit then treats the track as user-provided, `mute()`
  no longer stops the device, and the camera indicator stays on. This is the concern raised in the
  issue; LiveKit-created tracks avoid it.
- Unpublishing on "off": LiveKit mutes, not unpublishes, a camera that ended and could not be
  reopened. An unpublish model would then hold a muted publication next to a new one on the next
  "on". Following LiveKit's own model avoids two code paths for one state.

### D3. "Camera on" means published and not muted

The same rule holds for the local and the remote side, and both feed new signals:

```ts
cameras: ReadonlyMap<string, MediaStream>; // user id -> video, including this user
localCamera: boolean;
```

- Remote: `TrackSubscribed` with source `Camera` adds the participant's stream unless the
  publication is muted. `TrackMuted` / `TrackUnmuted` with source `Camera` remove or re-add it.
  `TrackUnsubscribed` of that track and `ParticipantDisconnected` remove it.
- Local: `LocalTrackPublished` and `TrackUnmuted` for the local camera set `localCamera = true` and
  put a **new** `MediaStream([track.mediaStreamTrack])` under the user's id. A new one is needed
  because `restart()` replaces the `MediaStreamTrack`, so a stream built earlier would show a
  stopped track. `TrackMuted` and `LocalTrackUnpublished` clear both. LiveKit's own mute after a
  lost device goes through the same events, so the panel shows the camera as off without extra code.
- When LiveKit reopens a camera that ended by itself, or after a phone browser returns from the
  background, it replaces the `MediaStreamTrack` and emits no mute event, only `Restarted` on the
  track. While the camera is on, that event builds a new local stream too.
- The existing microphone handlers keep checking `source === Microphone`, so camera mutes never
  touch `remoteMuted` or `localMuted`.

Alternative rejected: separate `localCamera: MediaStream | null` and `remoteCamera` fields. Tiles are
built from the participant list, so a map keyed by user id lets each tile look up its own stream,
and it does not assume two participants.

### D4. Errors

A new `CameraError` in `call-media.ts` wraps every failure of `setCamera(true)`: denied access
(`NotAllowedError`), no device (`NotFoundError`), a busy device, a refused publish and a failed
`unmute()`. Unlike the screen picker, a denial is reported, because nothing else tells the user
why the camera stayed off. `useCallError` maps it to `calls.camera.failed`. A failed "on" leaves the
camera off and the call untouched. `setCamera(false)` failures are swallowed: mute only stops a
local track.

### D5. Camera released on every end path

`cleanUp()` stops `cameraTrack` before it releases the microphone, whether the track is published,
publishing or muted. `onDropped` reaches `cleanUp()` without `room.disconnect()`, so LiveKit's
stop-on-unpublish is not relied on. A `createLocalVideoTrack` that resolves after the session closed
is stopped at once and never published (D2). `setCamera` runs through the existing `whileOpen`.

### D6. Store

`call.store.ts` exposes `cameraOn` (`signals.localCamera`), `cameras` (`signals.cameras`) and
`setCamera(on)`. A `cameraChanging` ref keeps the control busy until the change settles and turns a
second press into a no-op, held per session like `screenShareStarting`. Every call starting with
the camera off needs no code: `releaseMedia()` already resets the signals and drops the session
together with its track.

### D7. Tiles

```
  avatar tile (today)          video tile                    compact (under a screen)
  +----------------------+     +----------------------+      +----------------+
  |                      |     | +------------------+ |      | (o) Bora       |
  |        (  o  )       |     | |   #  video   #   | |      +----------------+
  |      112px avatar    |     | |   # contain  #   | |       avatar always
  |                      |     | |           (mic)  | |
  |   Bora   [You]       |     | +------------------+ |
  |   status line        |     |   Bora   [You]       |
  +----------------------+     |   status line        |
                               +----------------------+
```

- `CallTile` gets `stream?: MediaStream | null` and `mirrored?: boolean`. With a stream,
  `.call-tile-face` holds a `<video muted autoplay playsinline>` instead of `PersonAvatar`. The
  element is muted because the call audio plays through the existing audio players. `srcObject` is
  set through a template ref in `watchPostEffect`, as `CallScreenStage` does.
- With video, the face becomes a rectangle that fills the tile's free space (`flex: 1 1 auto`,
  `width: 100%`, rounded corners, `var(--action-color)` behind the video for the bars). The video
  uses `object-fit: contain`. The speaking `outline` and the muted badge stay on the face, so they
  follow the rectangle without new markup. The caption and status line stay below.
- The video's accessible label is `calls.camera.video` with the participant's name.
- `mirrored` applies `transform: scaleX(-1)` to the video only. `CallView` passes it for the user's
  own tile.
- `CallView` passes `stream` only to full-size tiles, and only while the call is held:
  `held && !screen ? calls.cameras.get(id) : null`. Compact tiles keep the avatar. The view held
  on another tab has idle signals, so it shows no video anyway.

### D8. Controls

- Dock order: mute, devices, camera, share, hang-up. The camera control is shown when `dock` and
  `phase === 'in-call'`, disabled while `joining` or `cameraChanging`. It shows `VideoOffIcon` with
  the name `calls.camera.turnOn` while off, and `VideoIcon` with `calls.camera.turnOff` and a
  distinct on-state style while on.
- Away from the call view (`!dock`), the same component shows the control only while
  `calls.cameraOn`, as `VideoIcon` with `calls.camera.turnOff`, and it only ever calls
  `setCamera(false)`. `CallBar` and `DirectoryCallBanner` need no change of their own: they already
  render `CallControls`, and they already hide the held call on its own view.
- Errors go through `message.error(callErrorMessage(error))`, as mute and share do.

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

  U->>C: camera on
  C->>S: setCamera(true)
  S->>M: session.setCamera(true)
  alt no camera track yet
    M->>L: createLocalVideoTrack()
    L-->>M: LocalVideoTrack (kept by the session)
    alt session closed meanwhile
      M->>M: stop track, publish nothing
    else still open
      M->>L: publishTrack(track, Camera)
      L-->>M: LocalTrackPublished(Camera)
    end
  else track exists (muted)
    M->>L: track.unmute() (reopens device)
    L-->>M: TrackUnmuted(Camera, local)
  end
  M-->>S: localCamera = true, cameras[Ada] = new MediaStream
  L-->>B: TrackSubscribed / TrackUnmuted(Camera)
  B-->>V: cameras[Ada] = MediaStream
  U->>C: camera off
  C->>S: setCamera(false)
  S->>M: session.setCamera(false)
  M->>L: track.mute() (stops device)
  L-->>M: TrackMuted(Camera, local)
  M-->>S: localCamera = false, cameras without Ada
  L-->>B: TrackMuted(Camera)
  B-->>V: cameras without Ada
```

## Risks / Trade-offs

- [Camera video adds about 2.3 Mbit/s per sender into LiveKit (180p + 360p + 720p layers) and up to
  about 1.7 Mbit/s to the viewer] → The docs task adds a camera bandwidth section. LiveKit defaults
  stay: tuning is a non-goal.
- [`unmute()` opens the camera again with `getUserMedia`, which can prompt again in Firefox when the
  permission was not remembered, or fail if another app took the camera] → A failure is a
  `CameraError`, the camera stays off, and the call continues.
- [Contain leaves bars around video whose shape differs from the tile, wide bars for portrait phone
  video] → Accepted. Nothing is cropped, and it matches the screen stage.
- [A call running during the upgrade has a token without `CAMERA`] → The publish is refused, the
  user sees the camera error, and the call continues. It clears with the next call.
- [Encoding three layers costs CPU on low-end devices] → Accepted with LiveKit defaults.

## Migration Plan

No data or configuration migration. API and panel ship in the same release. Rollback is a code
revert: old tokens refuse camera tracks and old panels never publish them.

## Manual verification

- Turning the camera on asks for access once. Allowing shows a mirrored preview on the user's tile
  and unmirrored video on the other side.
- Turning it off clears the browser's and the OS camera indicator; on again restores the video.
- Denying access, or a device without a camera, shows the camera error and the call continues.
- Portrait video from a phone is shown whole in the tile, with bars at the sides.
- The speaking outline and the muted badge stay visible on a tile with video, in light and dark.
- During a screen share the small tiles show avatars; after it ends the video comes back.
- Away from the call view the call bar or directory banner shows the camera-off control only
  while the camera is on, and using it turns the camera off.
- Hanging up, the peer hanging up, End & accept, and closing the tab all clear the camera indicator.
- Unplugging the camera while it is on shows the camera as off on both sides.
