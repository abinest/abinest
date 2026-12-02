// The only module that imports livekit-client, loaded on first use to keep it out of the main bundle.
import { type CallConnection } from "@abinest/contracts";

// Not inline: verbatimModuleSyntax would keep a bare import and load livekit-client eagerly.
import type { LocalAudioTrack, Participant } from "livekit-client";

export class MicrophoneUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Microphone is not available", { cause });
    this.name = "MicrophoneUnavailableError";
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

export interface CallMicrophone {
  track: LocalAudioTrack;
  release(): void;
}

export type CallConnectionQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export interface CallMediaSignals {
  // Both sets hold user ids: the API issues each token with the user id as the LiveKit identity.
  speaking: ReadonlySet<string>;
  remoteMuted: ReadonlySet<string>;
  quality: CallConnectionQuality;
  reconnecting: boolean;
  localMuted: boolean;
  devices: Readonly<Record<CallDeviceKind, readonly MediaDeviceInfo[]>>;
  activeDevices: Readonly<Partial<Record<CallDeviceKind, string>>>;
  canSelectSpeaker: boolean;
}

export const IDLE_CALL_SIGNALS: CallMediaSignals = Object.freeze({
  speaking: new Set<string>(),
  remoteMuted: new Set<string>(),
  quality: "unknown",
  reconnecting: false,
  localMuted: false,
  devices: { audioinput: [], audiooutput: [] },
  activeDevices: {},
  canSelectSpeaker: false,
});

export interface CallMediaSession {
  setMuted(muted: boolean): Promise<void>;
  /** `default` selects the system default. */
  switchDevice(kind: CallDeviceKind, deviceId: string): Promise<void>;
  disconnect(): Promise<void>;
}

export async function requestMicrophone(deviceId?: string): Promise<CallMicrophone> {
  const { createLocalAudioTrack } = await import("livekit-client");
  let track: LocalAudioTrack;
  try {
    // Throws too on an insecure origin, where mediaDevices does not exist.
    track = await createLocalAudioTrack({
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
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

/** `onDropped` runs only when the connection ends without `disconnect` being called. */
export async function connectCallMedia(
  connection: CallConnection,
  microphone: CallMicrophone,
  onDropped: () => void,
  onSignals: (signals: CallMediaSignals) => void = () => undefined,
  outputDeviceId?: string,
): Promise<CallMediaSession> {
  const { Room, RoomEvent, Track, supportsAudioOutputSelection } = await import("livekit-client");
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

  function cleanUp(): void {
    closed = true;
    for (const player of players) {
      player.remove();
    }
    players.clear();
    microphone.release();
  }

  room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
    if (track.kind !== Track.Kind.Audio) {
      return;
    }
    readMicrophoneMute(participant);
    const player = track.attach();
    players.add(player);
    document.body.append(player);
  });
  room.on(RoomEvent.TrackUnsubscribed, (track) => {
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
  });
  room.on(RoomEvent.TrackMuted, (publication, participant) => {
    if (publication.source === Track.Source.Microphone) {
      setMicrophoneMuted(participant, true);
    }
  });
  room.on(RoomEvent.TrackUnmuted, (publication, participant) => {
    if (publication.source === Track.Source.Microphone) {
      setMicrophoneMuted(participant, false);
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

    // A capture reopened after the call ended would leave the microphone in use.
    function releaseIfClosed(): void {
      if (closed) {
        microphone.release();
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

    return {
      setMuted: (muted) => whileOpen(() => (muted ? publication.mute() : unmute())),
      switchDevice: (kind, deviceId) =>
        whileOpen(() =>
          kind === "audioinput" ? switchMicrophone(deviceId) : switchSpeaker(deviceId),
        ),
      disconnect,
    };
  } catch (error) {
    await disconnect();
    throw error;
  }
}
