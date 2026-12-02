# Design

## Context

See proposal.md for the motivation and specs/call-audio-devices/spec.md for the behavior.

Today `requestMicrophone()` in `apps/panel/src/lib/call-media.ts` calls `getUserMedia` and returns a raw
`MediaStreamTrack`, which `connectCallMedia()` publishes with `publishTrack(track, { source: Microphone })`.
LiveKit wraps a raw track as user-provided. In livekit-client 2.25.0, `LocalParticipant.handleTrackEnded`
answers an ended user-provided track with `track.mute()`, and `LocalAudioTrack.unmute()` only re-captures
tracks that are not user-provided. The store's `muted` ref only changes on `toggleMute`, and
`connectCallMedia` drops `TrackMuted` for the local participant. Together these explain the stale mute
button and the silent unmute after an unplug.

Constraints:
- `voice-calls` requires microphone access before start or accept is sent, so capture must stay ahead of
  the request.
- `call-media.ts` is the only module that imports `livekit-client`, and it imports it dynamically so it
  stays out of the main bundle.
- `CallControls.vue` renders in the call view (`dock`), the directory banner and the call bar. Only the
  dock variant gets the device menu.

## Goals / Non-Goals

**Goals:**
- LiveKit owns the microphone track, so device switching, unplug recovery and release go through it.
- The store's mute state comes from the published track, not from the last button press.

**Non-Goals:**
- `stopMicTrackOnMute` (closing the microphone while muted).
- A device picker outside a held call, or device selection for call sounds.
- Sharing the stored choice across browsers or with the server.

## Decisions

### Capture through `createLocalAudioTrack`

`requestMicrophone(deviceId?)` imports `livekit-client` and calls
`createLocalAudioTrack({ deviceId, echoCancellation, noiseSuppression, autoGainControl })`. The result is a
`LocalAudioTrack` with `isUserProvided === false`, published as is. `createLocalTracks` turns a string
`deviceId` into `{ exact }` and retries with `{ ideal }` on failure, which is the missing-device fallback
the spec asks for. Without a stored id it passes no `deviceId`. A capture failure still becomes
`MicrophoneUnavailableError`. `CallMicrophone` keeps its `release()` (it calls `track.stop()`), and exposes
the `LocalAudioTrack` instead of the raw track.

Alternatives: `getUserMedia` first for permission, then `setMicrophoneEnabled` after connect. It opens the
device twice and adds latency after connect. Keeping the raw track and patching recovery ourselves would
re-implement what LiveKit already does for managed tracks.

### Device switching through the room

`CallMediaSession` gains `switchDevice(kind, deviceId)`, which calls `room.switchActiveDevice(kind, id)`.
For a muted microphone LiveKit records the device and opens it on unmute (`pendingDeviceChange`), which
meets the "while muted" scenario without our own bookkeeping. "System default" maps to `default`; on
browsers without a `default` input entry, the session passes the first listed device.

The speaker uses `new Room({ audioOutput: { deviceId } })` for the stored id and `switchActiveDevice('audiooutput', id)`
afterwards. `RemoteAudioTrack` applies the sink to the elements our `TrackSubscribed` handler attaches and to
tracks subscribed later. Support is read once from `supportsAudioOutputSelection()`.

### Device and mute signals

`CallMediaSignals` gains:
- `devices: { audioinput: MediaDeviceInfo[]; audiooutput: MediaDeviceInfo[] }`, read with
  `Room.getLocalDevices(kind, false)` after connect and on `RoomEvent.MediaDevicesChanged`. Chrome's
  `default` and `communications` entries are filtered out; the menu adds its own "System default".
- `activeDevices: { audioinput?: string; audiooutput?: string }`, from `room.getActiveDevice(kind)` and
  `RoomEvent.ActiveDeviceChanged`, so an automatic fallback shows as the current device.
- `localMuted: boolean`, from `RoomEvent.TrackMuted` / `TrackUnmuted` for the local microphone publication.

The store's `muted` follows `localMuted` while a session exists. `toggleMute` still flips `muted` first so the
button reacts at once, then calls `setMuted`; the event confirms it. When `setMuted(false)` throws (no
microphone left), the track stays muted, the store sets `muted` back to true and the error is shown. A
re-capture failure from LiveKit is a raw `DOMException`, so `setMuted` and `switchDevice` wrap it in
`MicrophoneUnavailableError` (microphone) or a new `AudioDeviceError` (speaker), mapped in `useCallError`.

### Remembering the choice

A small module `apps/panel/src/lib/call-devices.ts` reads and writes two `localStorage` keys
(`abinest.call.audioinput`, `abinest.call.audiooutput`), guarded with `try/catch` like the other storage
readers. The store writes them only from the user's `selectDevice` action; `ActiveDeviceChanged` from a
fallback never writes. "System default" removes the key. `connectTo` reads both before capture and passes
the output id to `connectCallMedia`.

### Menu UI

A new `CallDeviceMenu.vue` renders an `NDropdown` (already used in `DirectoryTree.vue`) triggered by a small
chevron `NButton` placed right of mute in `CallControls` when `dock` is set. Options are two `type: "group"`
entries (Microphone, Speaker) with a check icon on the active device. Device labels are user data, so they
are rendered as text; an empty label becomes `calls.devices.unnamed` with its position.

```mermaid
sequenceDiagram
    participant U as User
    participant V as CallView / CallDeviceMenu
    participant S as call.store
    participant L as localStorage (call-devices.ts)
    participant M as call-media.ts
    participant R as LiveKit Room

    U->>V: Call / Accept
    V->>S: start / accept
    S->>L: read audioinput, audiooutput
    S->>M: requestMicrophone(inputId)
    M->>R: createLocalAudioTrack(exact, then ideal)
    S->>S: callsApi.start / accept
    S->>M: connectCallMedia(connection, microphone, outputId)
    M->>R: new Room({ audioOutput }), connect, publishTrack
    R-->>M: devices, active devices, local mute
    M-->>S: onSignals(devices, activeDevices, localMuted)

    U->>V: choose a microphone
    V->>S: selectDevice(audioinput, id)
    S->>L: write id (or remove for System default)
    S->>M: session.switchDevice(audioinput, id)
    M->>R: switchActiveDevice (pending while muted)
    R-->>M: ActiveDeviceChanged
    M-->>S: onSignals(activeDevices)

    Note over R: active microphone unplugged
    R->>R: handleTrackEnded: restart on another device, else mute
    R-->>M: ActiveDeviceChanged or TrackMuted (local)
    M-->>S: onSignals(activeDevices / localMuted)

    U->>V: hang up
    V->>S: hangUp
    S->>M: session.disconnect
    M->>R: disconnect (stops published track) and microphone.release()
```

### Release

`cleanUp` in `connectCallMedia` keeps calling `microphone.release()`, which now stops the `LocalAudioTrack`.
`LocalTrack.restart` stops a track acquired after a manual stop, which covers a switch in flight at hang-up.
`room.disconnect()` also stops published tracks (`stopLocalTrackOnUnpublish` defaults to true).

## Risks / Trade-offs

- [The old microphone stays open while muted after a switch, until unmute] → Accepted; `stopMicTrackOnMute`
  would close it but makes Bluetooth headsets change mode on each mute.
- [Device labels are empty until permission is granted] → The menu is only shown while a call holds the
  microphone, so permission exists; the numbered fallback covers odd cases.
- [Safari and Firefox have no `default` input entry] → "System default" maps to the first listed device there,
  as LiveKit's own fallback does.
- [Unplug behavior is read from source, not reproduced] → Covered by unit tests on the signals and the
  manual checklist below.
- [`livekit-client` now loads at the microphone request instead of at connect] → Same click, same chunk;
  no change to the main bundle.

## Manual verification

- Start a call, switch microphone twice while unmuted; the peer hears each device.
- Mute, switch microphone, unmute; the peer hears the new device only after unmute.
- In Chrome, switch the speaker; in a browser without `setSinkId`, the Speaker section is absent.
- Unplug the active USB microphone mid-call; audio continues from the built-in one and the menu marks it.
- Unplug the only microphone; every mute control shows muted. Plug it back and unmute; audio returns.
- Hang up after switching devices; the browser's microphone indicator turns off.
- Reload and start a new call; the stored microphone and speaker are used. Unplug the stored microphone and
  start a call; it uses the default without an error.
- The directory banner and the call bar show no device control.
- Turkish locale shows the menu text in Turkish.
