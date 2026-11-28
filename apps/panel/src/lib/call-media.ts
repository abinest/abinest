// The only module that imports livekit-client, loaded on first use to keep it out of the main bundle.
import { type CallConnection } from "@abinest/contracts";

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

/** `onDropped` runs only when the connection ends without `disconnect` being called. */
export async function connectCallMedia(
  connection: CallConnection,
  microphone: CallMicrophone,
  onDropped: () => void,
): Promise<CallMediaSession> {
  const { Room, RoomEvent, Track } = await import("livekit-client");
  // The app handles page leave itself: LiveKit also acts on `beforeunload`, which fires before
  // the call can be recorded for hang-up and which the user can cancel.
  const room = new Room({ disconnectOnPageLeave: false });
  const players = new Set<HTMLMediaElement>();
  let closed = false;

  function cleanUp(): void {
    closed = true;
    for (const player of players) {
      player.remove();
    }
    players.clear();
    microphone.release();
  }

  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind !== Track.Kind.Audio) {
      return;
    }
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
    await room.connect(connection.url, connection.token);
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
