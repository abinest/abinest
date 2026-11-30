// The only module that imports livekit-client, loaded on first use to keep it out of the main bundle.
import { type CallConnection } from "@abinest/contracts";

// Not inline: verbatimModuleSyntax would keep a bare import and load livekit-client eagerly.
import type { Participant } from "livekit-client";

export class MicrophoneUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Microphone is not available", { cause });
    this.name = "MicrophoneUnavailableError";
  }
}

export interface CallMicrophone {
  track: MediaStreamTrack;
  release(): void;
}

export type CallConnectionQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export interface CallMediaSignals {
  // Both sets hold user ids: the API issues each token with the user id as the LiveKit identity.
  speaking: ReadonlySet<string>;
  remoteMuted: ReadonlySet<string>;
  quality: CallConnectionQuality;
  reconnecting: boolean;
}

export const IDLE_CALL_SIGNALS: CallMediaSignals = Object.freeze({
  speaking: new Set<string>(),
  remoteMuted: new Set<string>(),
  quality: "unknown",
  reconnecting: false,
});

export interface CallMediaSession {
  setMuted(muted: boolean): Promise<void>;
  disconnect(): Promise<void>;
}

export async function requestMicrophone(): Promise<CallMicrophone> {
  let stream: MediaStream;
  try {
    // Throws too on an insecure origin, where mediaDevices does not exist.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    throw new MicrophoneUnavailableError(error);
  }
  const [track] = stream.getAudioTracks();
  if (!track) {
    throw new MicrophoneUnavailableError();
  }
  return {
    track,
    release: () => {
      for (const item of stream.getTracks()) {
        item.stop();
      }
    },
  };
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
): Promise<CallMediaSession> {
  const { Room, RoomEvent, Track } = await import("livekit-client");
  // The app handles page leave itself: LiveKit also acts on `beforeunload`, which fires before
  // the call can be recorded for hang-up and which the user can cancel.
  const room = new Room({ disconnectOnPageLeave: false });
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
      setRemoteMuted(participant, true);
    }
  });
  room.on(RoomEvent.TrackUnmuted, (publication, participant) => {
    if (publication.source === Track.Source.Microphone) {
      setRemoteMuted(participant, false);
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

    return {
      setMuted: async (muted) => {
        await (muted ? publication.mute() : publication.unmute());
      },
      disconnect,
    };
  } catch (error) {
    await disconnect();
    throw error;
  }
}
