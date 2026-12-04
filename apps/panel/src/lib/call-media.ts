// The only module that imports livekit-client, loaded on first use to keep it out of the main bundle.
import { type CallConnection } from "@abinest/contracts";

// Not inline: verbatimModuleSyntax would keep bare imports and load these modules eagerly.
import type * as CallNoise from "@/lib/call-noise";
import type {
  AudioCaptureOptions,
  LocalAudioTrack,
  LocalTrack,
  LocalVideoTrack,
  Participant,
  RemoteTrack,
  RemoteTrackPublication,
  ScreenShareCaptureOptions,
  TrackPublication,
} from "livekit-client";

import { type CallAudioSettings, DEFAULT_CALL_AUDIO_SETTINGS } from "@/lib/call-devices";

export class MicrophoneUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Microphone is not available", { cause });
    this.name = "MicrophoneUnavailableError";
  }
}

export class ScreenShareError extends Error {
  constructor(cause?: unknown) {
    super("Screen share could not start", { cause });
    this.name = "ScreenShareError";
  }
}

export class CameraError extends Error {
  constructor(cause?: unknown) {
    super("Camera could not be turned on", { cause });
    this.name = "CameraError";
  }
}

export type CallDeviceKind = "audioinput" | "audiooutput";

/** A device the user chose did not open. */
export class AudioDeviceError extends Error {
  constructor(
    readonly kind: CallDeviceKind,
    cause?: unknown,
  ) {
    super("Audio device is not available", { cause });
    this.name = "AudioDeviceError";
  }
}

// Chromium's aliases for a real device that is listed on its own too.
const ALIAS_DEVICE_IDS = new Set(["default", "communications"]);

// The panel tab and system audio carry the other participant's voice, which would echo back to them.
const SCREEN_SHARE_OPTIONS: ScreenShareCaptureOptions = {
  audio: true,
  selfBrowserSurface: "exclude",
  systemAudio: "exclude",
  suppressLocalAudioPlayback: false,
};

export interface CallMicrophone {
  track: LocalAudioTrack;
  release(): void;
}

export type CallConnectionQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export type CallNoiseProcessing = "off" | "active" | "unavailable";

type NoiseModule = typeof CallNoise;

// The panel's processing replaces the browser's own denoising, so both never run at once.
function microphoneFilters(noiseSuppression: boolean): AudioCaptureOptions {
  return {
    echoCancellation: true,
    autoGainControl: true,
    noiseSuppression: !noiseSuppression,
    voiceIsolation: !noiseSuppression,
  };
}

export interface CallMediaSignals {
  // Both sets hold user ids: the API issues each token with the user id as the LiveKit identity.
  speaking: ReadonlySet<string>;
  remoteMuted: ReadonlySet<string>;
  quality: CallConnectionQuality;
  reconnecting: boolean;
  localMuted: boolean;
  remoteScreen: Readonly<{ userId: string; stream: MediaStream }> | null;
  localSharing: boolean;
  /** Set while this tab's share is off because that user started one. */
  shareReplacedBy: string | null;
  cameras: ReadonlyMap<string, MediaStream>;
  localCamera: boolean;
  devices: Readonly<Record<CallDeviceKind, readonly MediaDeviceInfo[]>>;
  activeDevices: Readonly<Partial<Record<CallDeviceKind, string>>>;
  canSelectSpeaker: boolean;
  processing: CallNoiseProcessing;
}

export const IDLE_CALL_SIGNALS: CallMediaSignals = Object.freeze({
  speaking: new Set<string>(),
  remoteMuted: new Set<string>(),
  quality: "unknown",
  reconnecting: false,
  localMuted: false,
  remoteScreen: null,
  localSharing: false,
  shareReplacedBy: null,
  cameras: new Map<string, MediaStream>(),
  localCamera: false,
  devices: { audioinput: [], audiooutput: [] },
  activeDevices: {},
  canSelectSpeaker: false,
  processing: "off",
});

export interface CallMediaSession {
  setMuted(muted: boolean): Promise<void>;
  /** `default` selects the system default. */
  switchDevice(kind: CallDeviceKind, deviceId: string): Promise<void>;
  /** Ignored once processing is unavailable for this call. */
  setAudioProcessing(settings: CallAudioSettings): Promise<void>;
  /** 0 to 100 on the gate's scale, or null while no processing runs. */
  readInputLevel(): number | null;
  /** Call straight from a user action: Safari refuses a capture requested after an await. */
  startScreenShare(): Promise<void>;
  stopScreenShare(): Promise<void>;
  setCamera(on: boolean): Promise<void>;
  /** The other participants whose camera is on screen; nobody's is received until it is named. */
  setVisibleCameras(userIds: ReadonlySet<string>): void;
  disconnect(): Promise<void>;
}

export function supportsScreenShare(): boolean {
  // mediaDevices does not exist on an insecure origin, and phone browsers lack getDisplayMedia.
  return (
    "mediaDevices" in navigator && typeof navigator.mediaDevices.getDisplayMedia === "function"
  );
}

export async function requestMicrophone(
  deviceId: string | undefined,
  noiseSuppression: boolean,
): Promise<CallMicrophone> {
  const { createLocalAudioTrack } = await import("livekit-client");
  let track: LocalAudioTrack;
  try {
    // Throws too on an insecure origin, where mediaDevices does not exist.
    track = await createLocalAudioTrack({
      ...microphoneFilters(noiseSuppression),
      // LiveKit tries a string id exactly first, then falls back to another device.
      ...(deviceId ? { deviceId } : {}),
    });
  } catch (error) {
    throw new MicrophoneUnavailableError(error);
  }
  return { track, release: () => track.stop() };
}

// The API proxies LiveKit signaling on the origin that served the panel.
function signalingUrl(): string {
  const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${scheme}//${window.location.host}/livekit`;
}

function loadNoiseModule(): Promise<NoiseModule | undefined> {
  // Rejects too where AudioWorklet is missing: the module subclasses AudioWorkletNode on load.
  return import("@/lib/call-noise")
    .then(async (noise) => {
      await noise.loadNoiseAssets();
      return noise;
    })
    .catch(() => undefined);
}

/**
 * `onDropped` runs only when the connection ends without `disconnect` being called.
 * Without `audioSettings` the microphone is not processed.
 * With `exclusiveShare`, another participant's new screen share stops this tab's.
 */
export async function connectCallMedia(
  connection: CallConnection,
  microphone: CallMicrophone,
  onDropped: () => void,
  onSignals: (signals: CallMediaSignals) => void = () => undefined,
  outputDeviceId?: string,
  audioSettings?: CallAudioSettings,
  { exclusiveShare = false }: { exclusiveShare?: boolean } = {},
): Promise<CallMediaSession> {
  // Started before connecting so the model is ready once the microphone is published.
  let noiseModule = audioSettings?.noiseSuppression ? loadNoiseModule() : undefined;
  const {
    createLocalScreenTracks,
    createLocalVideoTrack,
    Room,
    RoomEvent,
    Track,
    TrackEvent,
    supportsAudioOutputSelection,
  } = await import("livekit-client");
  const canSelectSpeaker = supportsAudioOutputSelection();

  async function listDevices(kind: CallDeviceKind): Promise<MediaDeviceInfo[]> {
    try {
      return await Room.getLocalDevices(kind, false);
    } catch {
      return [];
    }
  }

  // LiveKit would keep a missing id as the active output, so only a present one is applied.
  const output =
    canSelectSpeaker &&
    outputDeviceId &&
    (await listDevices("audiooutput")).some((device) => device.deviceId === outputDeviceId)
      ? outputDeviceId
      : undefined;
  // The app handles page leave itself: LiveKit also acts on `beforeunload`, which fires before
  // the call can be recorded for hang-up and which the user can cancel.
  const room = new Room({
    disconnectOnPageLeave: false,
    ...(output ? { audioOutput: { deviceId: output } } : {}),
  });
  const players = new Set<HTMLMediaElement>();
  // In the order they started: the last one is shown.
  let remoteScreens: {
    track: RemoteTrack;
    screen: NonNullable<CallMediaSignals["remoteScreen"]>;
  }[] = [];
  const localScreenTracks = new Set<LocalTrack>();
  let cameraTrack: LocalVideoTrack | undefined;
  let visibleCameras: ReadonlySet<string> = new Set<string>();
  let closed = false;
  let signals = IDLE_CALL_SIGNALS;

  function report(change: Partial<CallMediaSignals>): void {
    if (closed) {
      return;
    }
    signals = { ...signals, ...change };
    onSignals(signals);
  }

  function setRemoteMuted(participant: Participant, isMuted: boolean): void {
    if (
      participant === room.localParticipant ||
      signals.remoteMuted.has(participant.identity) === isMuted
    ) {
      return;
    }
    const remoteMuted = new Set(signals.remoteMuted);
    if (isMuted) {
      remoteMuted.add(participant.identity);
    } else {
      remoteMuted.delete(participant.identity);
    }
    report({ remoteMuted });
  }

  function setMicrophoneMuted(participant: Participant, isMuted: boolean): void {
    if (participant === room.localParticipant) {
      report({ localMuted: isMuted });
    } else {
      setRemoteMuted(participant, isMuted);
    }
  }

  function showCamera(identity: string, track: MediaStreamTrack | undefined): void {
    if (!track && !signals.cameras.has(identity)) {
      return;
    }
    const cameras = new Map(signals.cameras);
    if (track) {
      cameras.set(identity, new MediaStream([track]));
    } else {
      cameras.delete(identity);
    }
    report({ cameras, localCamera: cameras.has(room.localParticipant.identity) });
  }

  function readCamera(participant: Participant, publication: TrackPublication): void {
    if (publication.source === Track.Source.Camera) {
      const track = publication.isMuted ? undefined : publication.track?.mediaStreamTrack;
      showCamera(participant.identity, track);
    }
  }

  // Disabling keeps the publication subscribed and unmuted, so the camera still counts as on.
  function receiveCamera(participant: Participant): void {
    const publication = participant.getTrackPublication(Track.Source.Camera) as
      // Safe: only remote participants are passed here, and theirs are remote publications.
      RemoteTrackPublication | undefined;
    // LiveKit ignores the setting, with a warning, until the track is subscribed.
    if (publication?.track) {
      publication.setEnabled(visibleCameras.has(participant.identity));
    }
  }

  function readLocalShare(publication: TrackPublication, localSharing: boolean): void {
    if (publication.source === Track.Source.ScreenShare) {
      report({ localSharing });
    }
  }

  async function readDevices(): Promise<void> {
    const [audioinput, audiooutput] = await Promise.all(
      (["audioinput", "audiooutput"] as const).map(async (kind) =>
        (await listDevices(kind)).filter((device) => !ALIAS_DEVICE_IDS.has(device.deviceId)),
      ),
    );
    report({ devices: { audioinput: audioinput ?? [], audiooutput: audiooutput ?? [] } });
  }

  function readMicrophoneMute(participant: Participant): void {
    const microphone = participant.getTrackPublication(Track.Source.Microphone);
    if (microphone) {
      setRemoteMuted(participant, microphone.isMuted);
    }
  }

  function dropRemoteScreens(gone: (entry: (typeof remoteScreens)[number]) => boolean): void {
    const dropped = remoteScreens.filter(gone);
    if (dropped.length === 0) {
      return;
    }
    remoteScreens = remoteScreens.filter((entry) => !gone(entry));
    const replacementOver = dropped.some(
      (entry) => entry.screen.userId === signals.shareReplacedBy,
    );
    report({
      remoteScreen: remoteScreens.at(-1)?.screen ?? null,
      ...(replacementOver ? { shareReplacedBy: null } : {}),
    });
  }

  async function withdraw(tracks: LocalTrack[]): Promise<void> {
    await Promise.all(
      tracks.map(async (track) => {
        await room.localParticipant.unpublishTrack(track).catch(() => undefined);
        track.stop();
      }),
    );
  }

  // Picked tracks count before they are published, or two shares started at once could both stay.
  function yieldScreenShare(userId: string): void {
    const own = [...localScreenTracks].filter(
      (track) => track.mediaStreamTrack.readyState !== "ended",
    );
    if (own.length === 0) {
      return;
    }
    for (const track of own) {
      localScreenTracks.delete(track);
    }
    report({ shareReplacedBy: userId });
    void withdraw(own);
  }

  function stopScreenCapture(): void {
    for (const track of localScreenTracks) {
      track.stop();
    }
    localScreenTracks.clear();
  }

  function stopCamera(): void {
    cameraTrack?.stop();
    cameraTrack = undefined;
  }

  function cleanUp(): void {
    closed = true;
    for (const player of players) {
      player.remove();
    }
    players.clear();
    stopScreenCapture();
    stopCamera();
    microphone.release();
  }

  room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
    if (publication.source === Track.Source.ScreenShare) {
      const stream = new MediaStream([track.mediaStreamTrack]);
      const screen = { userId: participant.identity, stream };
      remoteScreens = [...remoteScreens, { track, screen }];
      report({ remoteScreen: screen });
      return;
    }
    if (publication.source === Track.Source.Camera) {
      publication.setEnabled(visibleCameras.has(participant.identity));
      readCamera(participant, publication);
      return;
    }
    if (track.kind !== Track.Kind.Audio) {
      return;
    }
    readMicrophoneMute(participant);
    const player = track.attach();
    players.add(player);
    document.body.append(player);
  });
  room.on(RoomEvent.TrackUnsubscribed, (track, publication, participant) => {
    dropRemoteScreens((entry) => entry.track === track);
    if (publication.source === Track.Source.Camera) {
      showCamera(participant.identity, undefined);
    }
    for (const player of track.detach()) {
      players.delete(player);
      player.remove();
    }
  });
  room.on(RoomEvent.ParticipantConnected, readMicrophoneMute);
  room.on(RoomEvent.ParticipantDisconnected, (participant) => {
    const speaking = new Set(signals.speaking);
    const remoteMuted = new Set(signals.remoteMuted);
    speaking.delete(participant.identity);
    remoteMuted.delete(participant.identity);
    report({ speaking, remoteMuted });
    showCamera(participant.identity, undefined);
    dropRemoteScreens((entry) => entry.screen.userId === participant.identity);
  });
  // Not TrackSubscribed, which also fires for a share that was there before this tab joined.
  room.on(RoomEvent.TrackPublished, (publication, participant) => {
    if (exclusiveShare && publication.source === Track.Source.ScreenShare) {
      yieldScreenShare(participant.identity);
    }
  });
  room.on(RoomEvent.TrackMuted, (publication, participant) => {
    if (publication.source === Track.Source.Microphone) {
      setMicrophoneMuted(participant, true);
    }
    readCamera(participant, publication);
  });
  room.on(RoomEvent.TrackUnmuted, (publication, participant) => {
    if (publication.source === Track.Source.Microphone) {
      setMicrophoneMuted(participant, false);
    }
    readCamera(participant, publication);
  });
  room.on(RoomEvent.LocalTrackPublished, (publication) => {
    readLocalShare(publication, true);
    readCamera(room.localParticipant, publication);
  });
  room.on(RoomEvent.LocalTrackUnpublished, (publication) => {
    readLocalShare(publication, false);
    if (publication.source === Track.Source.Camera) {
      showCamera(room.localParticipant.identity, undefined);
    }
  });
  room.on(RoomEvent.MediaDevicesChanged, () => void readDevices());
  room.on(RoomEvent.ActiveDeviceChanged, (kind, deviceId) => {
    if (kind !== "videoinput") {
      report({ activeDevices: { ...signals.activeDevices, [kind]: deviceId } });
    }
  });
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    report({ speaking: new Set(speakers.map((speaker) => speaker.identity)) });
  });
  room.on(RoomEvent.ConnectionQualityChanged, (quality, participant) => {
    if (participant === room.localParticipant) {
      report({ quality });
    }
  });
  room.on(RoomEvent.Reconnecting, () => report({ reconnecting: true }));
  room.on(RoomEvent.Reconnected, () => report({ reconnecting: false }));
  room.on(RoomEvent.Disconnected, () => {
    if (closed) {
      return;
    }
    cleanUp();
    onDropped();
  });

  async function disconnect(): Promise<void> {
    cleanUp();
    await room.disconnect();
  }

  try {
    await room.connect(signalingUrl(), connection.token);
    // Participants already in the room emit no ParticipantConnected.
    for (const participant of room.remoteParticipants.values()) {
      readMicrophoneMute(participant);
    }
    const publication = await room.localParticipant.publishTrack(microphone.track, {
      source: Track.Source.Microphone,
    });
    // Browsers block playback without a user gesture; this runs soon after the click that joined.
    await room.startAudio().catch(() => undefined);

    report({ canSelectSpeaker });
    await readDevices();

    // Only Chromium lists a literal `default` device.
    async function resolveDeviceId(kind: CallDeviceKind, deviceId: string): Promise<string> {
      if (deviceId !== "default") {
        return deviceId;
      }
      const devices = await listDevices(kind);
      return devices.some((device) => device.deviceId === deviceId)
        ? deviceId
        : (devices[0]?.deviceId ?? deviceId);
    }

    async function select(kind: CallDeviceKind, deviceId: string): Promise<void> {
      await room.switchActiveDevice(kind, await resolveDeviceId(kind, deviceId));
    }

    // Where to return when a microphone chosen while muted turns out not to open.
    let beforeMutedSwitch: string | undefined;

    async function switchMicrophone(deviceId: string): Promise<void> {
      const previous = room.getActiveDevice("audioinput") ?? "default";
      const muted = publication.isMuted;
      try {
        await select("audioinput", deviceId);
      } catch (error) {
        // LiveKit stops the old capture before opening the new one, so it has to be reopened.
        if (!closed) {
          await select("audioinput", previous).catch(() => publication.mute());
        }
        throw new AudioDeviceError("audioinput", error);
      }
      beforeMutedSwitch = muted ? (beforeMutedSwitch ?? previous) : undefined;
    }

    async function switchSpeaker(deviceId: string): Promise<void> {
      const previous = room.getActiveDevice("audiooutput") ?? "default";
      try {
        await select("audiooutput", deviceId);
      } catch (error) {
        // LiveKit rolls back only its option, not the participants that took the new output.
        await select("audiooutput", previous).catch(() => undefined);
        throw new AudioDeviceError("audiooutput", error);
      }
    }

    async function unmute(): Promise<void> {
      const previous = beforeMutedSwitch;
      beforeMutedSwitch = undefined;
      try {
        await publication.unmute();
      } catch (error) {
        if (previous !== undefined) {
          await select("audioinput", previous).catch(() => undefined);
          throw new AudioDeviceError("audioinput", error);
        }
        // LiveKit only retries the device it last captured, which may be gone.
        try {
          await select("audioinput", "default");
          if (!closed) {
            await publication.unmute();
          }
        } catch (fallbackError) {
          throw new MicrophoneUnavailableError(fallbackError);
        }
      }
    }

    // A capture reopened after the call ended would leave the device in use.
    function releaseIfClosed(): void {
      if (closed) {
        microphone.release();
        stopCamera();
      }
    }

    async function whileOpen(change: () => Promise<unknown>): Promise<void> {
      if (closed) {
        return;
      }
      try {
        await change();
      } finally {
        releaseIfClosed();
      }
    }

    const track = microphone.track;
    let settings = audioSettings ?? { ...DEFAULT_CALL_AUDIO_SETTINGS, noiseSuppression: false };
    let processor: CallNoise.NoiseProcessor | undefined;
    let processing: CallNoiseProcessing = "off";
    // Each microphone change takes several awaited steps; one must not land between another's.
    let microphoneChanges: Promise<unknown> = Promise.resolve();

    function inTurn<T>(change: () => Promise<T>): Promise<T> {
      const run = microphoneChanges.then(change, change);
      microphoneChanges = run.catch(() => undefined);
      return run;
    }

    function setProcessing(next: CallNoiseProcessing): void {
      processing = next;
      report({ processing: next });
    }

    // Without a device id LiveKit drops every constraint and captures with the browser's defaults.
    async function recapture(noiseSuppression: boolean): Promise<void> {
      const deviceId = room.getActiveDevice("audioinput") ?? (await track.getDeviceId(false));
      await track.restartTrack({
        ...microphoneFilters(noiseSuppression),
        ...(deviceId ? { deviceId } : {}),
      });
    }

    async function recaptureOrMute(noiseSuppression: boolean): Promise<boolean> {
      try {
        await recapture(noiseSuppression);
        return true;
      } catch {
        await publication.mute().catch(() => undefined);
        return false;
      }
    }

    async function stopProcessing(): Promise<void> {
      const running = processor;
      processor = undefined;
      if (running) {
        await track.stopProcessor().catch(() => undefined);
      }
    }

    async function fallBack(): Promise<void> {
      await stopProcessing();
      setProcessing("unavailable");
      if (!closed) {
        await recaptureOrMute(false);
      }
    }

    function onProcessorFailure(): void {
      void whileOpen(() =>
        inTurn(async () => {
          if (processing === "active") {
            await fallBack();
          }
        }),
      ).catch(() => undefined);
    }

    /** False only when the call is still open and has to fall back to the browser filters. */
    async function attachProcessor(wanted: CallAudioSettings): Promise<boolean> {
      const noise = await (noiseModule ??= loadNoiseModule());
      if (!noise || closed) {
        return closed;
      }
      let next: CallNoise.NoiseProcessor | undefined;
      try {
        next = await noise.createNoiseProcessor(noise.gateConfigOf(wanted), onProcessorFailure);
        await track.setProcessor(next);
      } catch {
        await next?.destroy();
        return closed;
      }
      processor = next;
      setProcessing("active");
      return true;
    }

    async function startProcessing(wanted: CallAudioSettings): Promise<void> {
      if (!(await attachProcessor(wanted))) {
        await fallBack();
      }
    }

    async function changeNoiseSuppression(
      previous: CallAudioSettings,
      next: CallAudioSettings,
    ): Promise<void> {
      if (!next.noiseSuppression) {
        await stopProcessing();
        setProcessing("off");
      }
      try {
        await recapture(next.noiseSuppression);
      } catch (error) {
        if (!closed && (await recaptureOrMute(previous.noiseSuppression))) {
          if (previous.noiseSuppression) {
            await startProcessing(previous);
          }
        }
        throw new AudioDeviceError("audioinput", error);
      }
      settings = next;
      if (next.noiseSuppression && !closed) {
        await startProcessing(next);
      }
    }

    async function setAudioProcessing(next: CallAudioSettings): Promise<void> {
      const previous = settings;
      if (processing === "unavailable") {
        return;
      }
      if (next.noiseSuppression !== previous.noiseSuppression) {
        await changeNoiseSuppression(previous, next);
        return;
      }
      settings = next;
      const noise = processor && (await noiseModule);
      if (processor && noise) {
        processor.configure(noise.gateConfigOf(next));
      }
    }

    async function publishScreen(tracks: LocalTrack[]): Promise<void> {
      // All settle first: a publish still in flight has no publication to take back yet.
      const results = await Promise.allSettled(
        tracks.map((track) => room.localParticipant.publishTrack(track)),
      );
      const failed = results.find((result) => result.status === "rejected");
      if (failed) {
        await withdraw(tracks);
        throw failed.reason;
      }
    }

    async function startScreenShare(): Promise<void> {
      let tracks: LocalTrack[] = [];
      const yielded = () => tracks.some((track) => !localScreenTracks.has(track));
      try {
        // Not setScreenShareEnabled: it hands over the tracks too late to stop a pick made after the call.
        // Copied because LiveKit writes its default resolution into the options.
        tracks = await createLocalScreenTracks({ ...SCREEN_SHARE_OPTIONS });
        for (const track of tracks) {
          localScreenTracks.add(track);
        }
        if (closed) {
          stopScreenCapture();
          return;
        }
        report({ shareReplacedBy: null });
        await publishScreen(tracks);
        // LiveKit cannot take back a publish it has not registered yet, so it is done again.
        if (yielded()) {
          await withdraw(tracks);
        }
      } catch (error) {
        // A dismissed picker, which browsers report the same way as a denied permission.
        const dismissed = error instanceof DOMException && error.name === "NotAllowedError";
        if (closed || dismissed || yielded()) {
          return;
        }
        throw new ScreenShareError(error);
      }
    }

    async function publishCamera(): Promise<void> {
      // Not setCameraEnabled: it hands over the track too late to stop one granted after the call.
      const track = await createLocalVideoTrack();
      cameraTrack = track;
      if (closed) {
        stopCamera();
        return;
      }
      // LiveKit reopens an ended camera on a new media track without any mute event.
      track.on(TrackEvent.Restarted, () => {
        if (signals.localCamera) {
          showCamera(room.localParticipant.identity, track.mediaStreamTrack);
        }
      });
      try {
        await room.localParticipant.publishTrack(track, { source: Track.Source.Camera });
      } catch (error) {
        await room.localParticipant.unpublishTrack(track).catch(() => undefined);
        stopCamera();
        throw error;
      }
    }

    async function turnCameraOn(): Promise<void> {
      try {
        await (cameraTrack ? cameraTrack.unmute() : publishCamera());
      } catch (error) {
        if (!closed) {
          throw new CameraError(error);
        }
      }
    }

    async function turnCameraOff(): Promise<void> {
      await cameraTrack?.mute().catch(() => undefined);
    }

    if (settings.noiseSuppression) {
      await startProcessing(settings);
    }

    return {
      setCamera: (on) => whileOpen(on ? turnCameraOn : turnCameraOff),
      setVisibleCameras: (userIds) => {
        visibleCameras = userIds;
        if (!closed) {
          room.remoteParticipants.forEach(receiveCamera);
        }
      },
      startScreenShare: () => whileOpen(startScreenShare),
      stopScreenShare: () => whileOpen(() => room.localParticipant.setScreenShareEnabled(false)),
      setMuted: (muted) => whileOpen(() => (muted ? publication.mute() : unmute())),
      switchDevice: (kind, deviceId) =>
        whileOpen(() =>
          kind === "audioinput"
            ? inTurn(() => switchMicrophone(deviceId))
            : switchSpeaker(deviceId),
        ),
      setAudioProcessing: (next) => whileOpen(() => inTurn(() => setAudioProcessing(next))),
      readInputLevel: () => (processor ? processor.readLevel() : null),
      disconnect,
    };
  } catch (error) {
    await disconnect();
    throw error;
  }
}
