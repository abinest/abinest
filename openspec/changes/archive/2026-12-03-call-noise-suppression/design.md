# Design

## Context

See proposal.md for the motivation and specs/call-audio-processing/spec.md for the behavior.

Today `requestMicrophone()` in `apps/panel/src/lib/call-media.ts` captures the microphone with
`createLocalAudioTrack({ echoCancellation, noiseSuppression, voiceIsolation, autoGainControl, deviceId })`
before the room exists. `connectCallMedia()` publishes it after `room.connect`. Device switches go through
`room.switchActiveDevice`, serialized by the call view's busy trigger.

Facts from livekit-client 2.25.0 that shape the approach:
- `LocalAudioTrack.setProcessor` throws when the track has no audio context. The track gets the room's
  context in `publishTrack`, so a processor can only be attached after publishing.
- The room's context is created by `getNewAudioContext()` with no `sampleRate`, so it runs at the device
  rate (often 44.1 kHz).
- `LocalTrack.restart` builds `audio: deviceId ? { deviceId, ...otherConstraints } : true`. Without a
  `deviceId` every constraint is dropped.
- On restart (device switch, unplug recovery, unmute after a pending switch) LiveKit stops the old capture
  first, then calls `processor.restart({ track: newTrack, audioContext })` and puts
  `processor.processedTrack` on the sender.
- `stopProcessor()` stops `processedTrack`, calls `destroy()`, and puts the raw track back on the sender.
  `track.stop()` also destroys the processor, without awaiting it.
- Mute disables the raw `MediaStreamTrack` (`stopMicTrackOnMute` stays off), so processing sees silence.

Facts from `@sapphi-red/web-noise-suppressor` 0.4.2:
- `RnnoiseWorkletNode` assumes a 48 kHz context and takes only `maxChannels` and `wasmBinary`.
  `loadRnnoise({ url, simdUrl })` picks the SIMD build when available.
- `NoiseGateWorkletNode` reads `openThreshold`, `closeThreshold` (dB), `holdMs` and `maxChannels` once,
  in its constructor. It has no runtime parameters. It measures raw RMS per 128-sample block and switches
  without ramps. Its `process` returns `false` when its input has no channels.
- The package has no dependencies. Worklets and wasm files are separate package exports.

## Goals / Non-Goals

**Goals:**
- The processor is a LiveKit `TrackProcessor`, so device switches, unplug recovery, mute and release keep
  working through the paths `call-audio-devices` already relies on.
- With noise suppression off, the call behaves exactly as today: no processor, same constraints.
- The level bar measures the same signal the gate measures.

**Non-Goals:**
- Processing remote audio or screen-share audio.
- Smoothing the gate's open and close transitions (see Risks).
- Sharing settings across browsers.

## Decisions

### A processor that owns a 48 kHz context

A new module `apps/panel/src/lib/call-noise.ts` exports a `TrackProcessor<Track.Kind.Audio>` factory. It is
imported only from `call-media.ts`, inside its dynamic `livekit-client` boundary, so the package stays out
of the main bundle. The processor ignores the `audioContext` LiveKit passes and creates its own
`AudioContext({ sampleRate: 48000, latencyHint: "interactive" })`. The graph:

```mermaid
flowchart LR
  mic["raw mic MediaStreamTrack<br/>(LocalAudioTrack)"] --> src[MediaStreamSource]
  subgraph ctx["processor AudioContext @ 48 kHz"]
    src --> rn[RnnoiseWorkletNode]
    rn --> an["AnalyserNode<br/>(level bar)"]
    rn -->|gate on| gate["NoiseGateWorkletNode<br/>open / close / hold"]
    rn -->|gate off| dest[MediaStreamDestination]
    gate --> dest
  end
  dest -->|processedTrack| sender["RTCRtpSender<br/>(LiveKit replaceTrack)"]
  sender --> sfu[LiveKit server]
```

- `init` adds both worklet modules to the context, builds the graph and resumes the context. If the
  context is not `running` after resume, or any step throws, `init` rejects.
- `processedTrack` is the destination's track. It stays the same across `restart`, so LiveKit's
  `replaceTrack` after a restart is a no-op swap.
- `restart({ track })` reconnects a new source to the existing RNNoise node and rebuilds the gate node,
  because a gate whose input went empty during the swap may have stopped processing.
- `destroy` disconnects every node, calls `destroy()` on the worklet nodes, stops `processedTrack` and
  closes the context. It must be idempotent, since both `stopProcessor` and `track.stop` call it.
- `configure({ gate, openDb })` rewires `rn -> dest` or `rn -> gate -> dest`, and rebuilds the gate node
  when the threshold changes. No LiveKit call is involved.
- `readLevel()` returns the analyser's current RMS mapped to the 0-100 slider scale.

Alternatives: using the room's context would run RNNoise at the wrong rate on 44.1 kHz devices. Passing our
own 48 kHz context through `webAudioMix` would also move remote playback onto Web Audio and change how
speaker selection works. A single processor that bypasses RNNoise while noise suppression is off was
rejected: noise suppression off has to keep today's behavior, including when the processor cannot load.

### Assets load in parallel with connecting

`call-noise.ts` imports the worklet files and both wasm builds with Vite `?url`. The gate worklet is about
1 KB, under Vite's inline limit, so it is imported with `?url&no-inline`: otherwise it becomes a `data:`
URL, which `audioWorklet.addModule` support and any future CSP may refuse. At the start of
`connectCallMedia`, when noise suppression is on, the session starts one promise that imports the module
and fetches the wasm binary (`loadRnnoise`). It runs alongside `room.connect`, and `setProcessor` awaits it
after `publishTrack`. The wasm `ArrayBuffer` is cached at module level for later calls. This keeps the
window of unprocessed audio after publishing as short as context creation and worklet setup.

### Capture constraints follow the setting, and always carry a device

`requestMicrophone(deviceId, noiseSuppression)` and every later restart use one helper:

| Setting | echoCancellation | autoGainControl | noiseSuppression | voiceIsolation |
|---|---|---|---|---|
| Noise suppression on | true | true | false | false |
| Noise suppression off | true | true | true | true |

Toggling noise suppression calls `track.restartTrack({ ...constraints, deviceId })`. The `deviceId` is
`room.getActiveDevice("audioinput")`, which is `default` while the call follows the system default on
Chromium, falling back to `await track.getDeviceId(false)`. Without it LiveKit would drop every
constraint. Device switches already go through `setDeviceId`, which keeps the constraints the track holds.

### Toggle order and fallback

```mermaid
sequenceDiagram
  participant UI as CallAudioSettings
  participant S as call.store
  participant M as CallMediaSession
  participant T as LocalAudioTrack
  participant P as NoiseProcessor

  UI->>S: update({ noiseSuppression: true })
  S->>M: setAudioProcessing(next)
  M->>T: restartTrack(on constraints + deviceId)
  alt microphone does not reopen
    M->>T: restartTrack(previous constraints + deviceId)
    M-->>S: throw AudioDeviceError (store reverts setting, shows error)
  end
  M->>P: create + await assets
  M->>T: setProcessor(P)
  alt processor fails
    M->>T: restartTrack(off constraints + deviceId)
    M-->>S: signal processing = "unavailable" (store keeps the choice)
  end
  M->>P: configure({ gate, openDb })
  S->>S: write localStorage

  UI->>S: update({ noiseSuppression: false })
  S->>M: setAudioProcessing(next)
  M->>T: stopProcessor()
  M->>T: restartTrack(off constraints + deviceId)
```

- The call start follows the same path: capture with the stored setting, publish, then attach. A processor
  failure there restarts with the off constraints, so the call keeps the browser filters.
- Gate on/off and threshold changes only call `configure`. While noise suppression is off they only update
  the stored choice, which `configure` applies the next time the processor starts.
- A processor that dies mid-call (context closed, worklet error) is treated like an init failure: the
  session stops it, restarts with the off constraints and reports `unavailable`.
- Once `unavailable` is reported, the session ignores further processing changes for that call. The
  popover shows the note and disables its controls.

### One queue for microphone changes

Device switches and processing changes both take several awaited steps, and each step locks the track only
for itself. The session runs `switchDevice("audioinput")` and `setAudioProcessing` through one promise
queue, so a switch cannot land between a restart and `setProcessor`. Both still go through `whileOpen`, so a
capture reopened after the call ended is released (`call-audio-devices` delta). The popover controls stay
disabled while a change is in flight, as the device trigger does today.

### Thresholds and the slider scale

The slider holds 0-100, mapped linearly to -80..-20 dB for the open threshold (`openDb = -80 + 0.6 * v`).
The close threshold is `openDb - 6` and `holdMs` is 250. Auto is slider value 50 (-50 dB open, -56 dB
close), the starting values in issue #63. The level bar uses the same mapping, so the handle and the bar
line up. Only the mapping and these constants know about decibels. The UI never shows them.

### Level bar

`CallMediaSession` exposes `readInputLevel(): number | null`, which is `null` while no processor runs. The
popover reads it in a `requestAnimationFrame` loop that runs only while the popover is open, and keeps the
value in a component-local ref with a short decay for display. The level is not put in the store or in
`CallMediaSignals`: 60 updates per second would make every subscriber of the store recompute.

The analyser sits after RNNoise and before the gate, which is the signal the gate compares to its
thresholds. It computes RMS over its time-domain buffer (`fftSize` 1024, about 21 ms). That is longer than
the gate's 128-sample block, so the bar is slightly smoother than what the gate sees.

### Stored settings

`call-devices.ts` gets `readCallAudioSettings()` and `writeCallAudioSettings()` over one `localStorage` key,
`abinest.call.audioProcessing`, holding `{ noiseSuppression, noiseGate, gateMode, gateLevel }`. Reads
parse with a local Zod schema field by field, so a corrupt or partial value falls back to the defaults
(`true`, `false`, `"auto"`, no level) for the bad fields only. Writes swallow storage errors like the device
helpers. A Manual level is kept while Auto is chosen.

### Store and session surface

- `CallMediaSession` gains `setAudioProcessing(settings)` and `readInputLevel()`.
- `CallMediaSignals` gains `processing: "off" | "active" | "unavailable"`.
- `call.store.ts` keeps `audioSettings` (read from storage at store creation), `audioSettingsChanging`, and
  `updateAudioSettings(patch)`. It applies through the session when one is held, writes storage after
  success, and reverts the ref on a device error. `connectTo` passes the stored settings to
  `requestMicrophone` and `connectCallMedia`, and applies a choice made while connecting once the
  session exists. The store forwards `readInputLevel()` for the popover.

### Popover

`CallAudioSettings.vue` renders next to `CallDeviceMenu` in `CallControls.vue`, under the same
`v-if="dock"`. The trigger is an `NButton` like the other bar controls. The panel and everything in it
are the panel's own markup on theme variables, with no Naive component: the level and the threshold
have to share one track, which `NSlider` and `NProgress` cannot express (and `NProgress`'s 200 ms
width transition makes a live level lag far behind).

- The panel is a non-modal `role="dialog"`, positioned against the whole control bar so a narrow
  screen cannot cut it off. It closes on a press outside, on Escape (focus returns to the trigger) and
  on the trigger.
- Noise suppression and noise gate are `<button role="switch">`. Auto/Manual are native radios styled
  as two segments.
- `CallGateTrack.vue` stacks a native `<input type="range">` (0-100) over an `aria-hidden` SVG bar,
  inset by half the handle width so both share one scale. The fill is `--success-color` while the level
  passes the gate and `--text-color-3` while it is below the threshold. The SVG width is an attribute,
  so no inline style is needed.
- The Auto/Manual choice is rendered only while the gate runs, and the track and its hint only in
  Manual.
- The track owns the `requestAnimationFrame` loop, so the level is read only while the bar is shown.
- A drag applies on `pointerup`, keyboard steps 250 ms after the last one, and a pending step when the
  panel closes.
- While a change applies, controls get `aria-disabled` and ignore input instead of `disabled`, so
  keyboard focus is kept.
- When `processing` is `unavailable`, a note says noise suppression is not supported in this browser
  and both switches are disabled.
- Device errors use `callErrorMessage` with `useMessage().error`, as the device menu does.

## Risks / Trade-offs

- [The gate switches without ramps, so speech onsets and offsets can click] → Start with the hold time
  above and tune by ear. If clicks are audible, a later change writes our own gate worklet with ramps.
- [Firefox cannot connect a 44.1 kHz microphone to a 48 kHz context] → `createMediaStreamSource` throws,
  `init` rejects, and the call falls back with the not-supported note. Those users keep today's behavior.
- [Safari or Chrome may leave a context created after several awaits `suspended`] → `init` resumes it
  and rejects if it is not running, which falls back. The capture permission prompt usually grants
  autoplay.
- [Restarting the capture to toggle noise suppression cuts audio briefly] → Acceptable for a deliberate
  toggle. Gate changes do not restart.
- [Fixed Auto thresholds may not suit every microphone] → Manual exists for that. The Auto constants are
  tuned with real microphones before merging.
- [Unprocessed audio is sent between publish and `setProcessor`] → Assets are prefetched during connect,
  so the window is the context and worklet setup only.
- [The speaking indicator follows the processed audio] → Intended: with the gate on, noise no longer
  lights the indicator. `call-view`'s requirement is unchanged because it already follows the server's
  report.

## Migration Plan

Panel-only. Browsers without stored settings start with noise suppression on, the gate off and Auto
sensitivity. Rollback is reverting the panel. The stored key is ignored by older builds.

## Manual verification

- With a fan or keyboard noise nearby, the other participant hears the noise removed with suppression on,
  and back with it off. The call does not reconnect and mute stays as it was.
- With the gate on, the other participant hears silence between sentences, and Ada's tile on their view
  stops showing the speaking indicator while she is silent.
- The level bar moves with speech and stays empty while muted. In Manual, moving the handle right keeps
  quiet sounds from opening the gate.
- Switching microphones keeps processing. Unplugging the active microphone recovers as before.
- After toggling settings and switching devices, hanging up turns off the browser's microphone indicator.
- In Firefox with a 44.1 kHz microphone, the popover shows the not-supported note and the call works.
- Light and dark themes, English and Turkish.

## Open Questions

- The exact Auto constants and the -80..-20 dB range are starting values. Tuning them changes no spec,
  approach or task.
