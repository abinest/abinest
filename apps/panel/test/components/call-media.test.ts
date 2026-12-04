import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type CallAudioSettings } from "@/lib/call-devices";
import {
  AudioDeviceError,
  CameraError,
  type CallMediaSession,
  type CallMicrophone,
  connectCallMedia,
  MicrophoneUnavailableError,
  requestMicrophone,
  ScreenShareError,
  supportsScreenShare,
} from "@/lib/call-media";

const livekit = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const publication = { mute: vi.fn(), unmute: vi.fn(), isMuted: false };
  const getLocalDevices = vi.fn();
  const supportsAudioOutputSelection = vi.fn();
  const room = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
    }),
    connect: vi.fn(),
    disconnect: vi.fn(),
    startAudio: vi.fn(),
    switchActiveDevice: vi.fn(),
    getActiveDevice: vi.fn(),
    localParticipant: {
      identity: "ada",
      publishTrack: vi.fn(),
      unpublishTrack: vi.fn(),
      setScreenShareEnabled: vi.fn(),
    },
    remoteParticipants: new Map<string, unknown>(),
  };
  const createLocalAudioTrack = vi.fn();
  const createLocalScreenTracks = vi.fn();
  const createLocalVideoTrack = vi.fn();
  return {
    createLocalAudioTrack,
    createLocalScreenTracks,
    createLocalVideoTrack,
    getLocalDevices,
    handlers,
    publication,
    room,
    supportsAudioOutputSelection,
  };
});

vi.mock("livekit-client", () => ({
  createLocalAudioTrack: livekit.createLocalAudioTrack,
  createLocalScreenTracks: livekit.createLocalScreenTracks,
  createLocalVideoTrack: livekit.createLocalVideoTrack,
  TrackEvent: { Restarted: "restarted" },
  Room: Object.assign(
    vi.fn(function Room() {
      return livekit.room;
    }),
    { getLocalDevices: livekit.getLocalDevices },
  ),
  supportsAudioOutputSelection: livekit.supportsAudioOutputSelection,
  RoomEvent: {
    TrackSubscribed: "subscribed",
    TrackUnsubscribed: "unsubscribed",
    Disconnected: "disconnected",
    ParticipantConnected: "participantConnected",
    ParticipantDisconnected: "participantDisconnected",
    TrackMuted: "trackMuted",
    TrackUnmuted: "trackUnmuted",
    ActiveSpeakersChanged: "activeSpeakersChanged",
    ConnectionQualityChanged: "connectionQualityChanged",
    Reconnecting: "reconnecting",
    Reconnected: "reconnected",
    MediaDevicesChanged: "mediaDevicesChanged",
    ActiveDeviceChanged: "activeDeviceChanged",
    LocalTrackPublished: "localTrackPublished",
    LocalTrackUnpublished: "localTrackUnpublished",
    TrackPublished: "trackPublished",
  },
  Track: {
    Kind: { Audio: "audio", Video: "video" },
    Source: {
      Microphone: "microphone",
      Camera: "camera",
      ScreenShare: "screen_share",
      ScreenShareAudio: "screen_share_audio",
    },
  },
}));

const noise = vi.hoisted(() => {
  interface Gate {
    on: boolean;
    level: number;
  }
  const processors: {
    gate: Gate;
    onFailure: () => void;
    configure: ReturnType<typeof vi.fn>;
    readLevel: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }[] = [];
  const createNoiseProcessor = vi.fn(async (gate: Gate, onFailure: () => void) => {
    const processor = {
      gate,
      onFailure,
      configure: vi.fn(),
      readLevel: vi.fn(() => 42),
      destroy: vi.fn(async () => undefined),
    };
    processors.push(processor);
    return processor;
  });
  return {
    processors,
    createNoiseProcessor,
    loadNoiseAssets: vi.fn(async () => new ArrayBuffer(8)),
    gateConfigOf: (settings: { noiseGate: boolean; gateMode: string; gateLevel?: number }) => ({
      on: settings.noiseGate,
      level: settings.gateMode === "manual" ? (settings.gateLevel ?? 50) : 50,
    }),
  };
});

vi.mock("@/lib/call-noise", () => ({
  createNoiseProcessor: noise.createNoiseProcessor,
  loadNoiseAssets: noise.loadNoiseAssets,
  gateConfigOf: noise.gateConfigOf,
}));

const connection = { token: "jwt" };

function openPageAt(url: string): void {
  // happy-dom's own control for the page address; the DOM types do not know it.
  (window as unknown as { happyDOM: { setURL(next: string): void } }).happyDOM.setURL(url);
}

function remote(identity: string, microphoneMuted?: boolean) {
  return {
    identity,
    getTrackPublication: (source: string) =>
      source === "microphone" && microphoneMuted !== undefined
        ? { source, isMuted: microphoneMuted }
        : undefined,
  };
}

function emit(event: string, ...args: unknown[]): void {
  livekit.handlers.get(event)!(...args);
}

function device(kind: MediaDeviceKind, deviceId: string): MediaDeviceInfo {
  return { kind, deviceId, label: deviceId, groupId: deviceId, toJSON: () => ({}) };
}

function listDevices(ids: Partial<Record<MediaDeviceKind, string[]>>): void {
  livekit.getLocalDevices.mockImplementation(async (kind: MediaDeviceKind) =>
    (ids[kind] ?? []).map((id) => device(kind, id)),
  );
}

function remoteAudio() {
  const player = document.createElement("audio");
  return { kind: "audio", attach: () => player, detach: () => [player], player };
}

function remoteScreen() {
  return { kind: "video", mediaStreamTrack: { kind: "video" }, detach: () => [] };
}

describe("call media", () => {
  const release = vi.fn();
  const microphone = { track: {} as CallMicrophone["track"], release };
  const onDropped = vi.fn();
  const onSignals = vi.fn();

  function lastSignals() {
    return onSignals.mock.lastCall?.[0];
  }

  beforeEach(() => {
    vi.clearAllMocks();
    livekit.handlers.clear();
    livekit.room.remoteParticipants.clear();
    document.body.innerHTML = "";
    livekit.room.connect.mockResolvedValue(undefined);
    livekit.room.disconnect.mockResolvedValue(undefined);
    livekit.room.startAudio.mockResolvedValue(undefined);
    livekit.room.localParticipant.publishTrack.mockResolvedValue(livekit.publication);
    livekit.room.switchActiveDevice.mockReset().mockResolvedValue(true);
    livekit.room.getActiveDevice.mockReset();
    livekit.publication.mute.mockReset();
    livekit.publication.unmute.mockReset();
    livekit.publication.isMuted = false;
    livekit.supportsAudioOutputSelection.mockReturnValue(true);
    listDevices({
      audioinput: ["default", "communications", "built-in", "headset"],
      audiooutput: ["default", "speakers", "headset-out"],
    });
  });

  it("leaves page-unload handling to the app", async () => {
    const { Room } = await import("livekit-client");

    await connectCallMedia(connection, microphone, onDropped);

    expect(Room).toHaveBeenCalledWith({ disconnectOnPageLeave: false });
  });

  it.each([
    ["https://chat.example.com/rooms/r1", "wss://chat.example.com/livekit"],
    ["https://chat.example.com:8443/calls/c1?x=1", "wss://chat.example.com:8443/livekit"],
    ["http://localhost:5173/", "ws://localhost:5173/livekit"],
    ["http://192.168.1.20:3000/rooms/r1", "ws://192.168.1.20:3000/livekit"],
  ])("connects a page at %s to %s", async (page, signaling) => {
    openPageAt(page);

    await connectCallMedia(connection, microphone, onDropped);

    expect(livekit.room.connect).toHaveBeenCalledWith(signaling, connection.token);
  });

  it("connects and publishes the granted microphone", async () => {
    await connectCallMedia(connection, microphone, onDropped);

    expect(livekit.room.connect).toHaveBeenCalledWith(expect.any(String), connection.token);
    expect(livekit.room.localParticipant.publishTrack).toHaveBeenCalledWith(microphone.track, {
      source: "microphone",
    });
  });

  it("plays remote audio and removes the player afterwards", async () => {
    await connectCallMedia(connection, microphone, onDropped);
    const track = remoteAudio();

    livekit.handlers.get("subscribed")!(track, {}, remote("bora"));
    expect(document.body.contains(track.player)).toBe(true);

    livekit.handlers.get("unsubscribed")!(track, {}, remote("bora"));
    expect(document.body.contains(track.player)).toBe(false);
  });

  it("mutes and unmutes the publication", async () => {
    const session = await connectCallMedia(connection, microphone, onDropped);

    await session.setMuted(true);
    await session.setMuted(false);

    expect(livekit.publication.mute).toHaveBeenCalledTimes(1);
    expect(livekit.publication.unmute).toHaveBeenCalledTimes(1);
  });

  it("cleans up on disconnect without reporting a drop", async () => {
    const session = await connectCallMedia(connection, microphone, onDropped);
    const track = remoteAudio();
    livekit.handlers.get("subscribed")!(track, {}, remote("bora"));
    livekit.room.disconnect.mockImplementation(async () => {
      livekit.handlers.get("disconnected")!();
    });

    await session.disconnect();

    expect(release).toHaveBeenCalled();
    expect(document.body.contains(track.player)).toBe(false);
    expect(onDropped).not.toHaveBeenCalled();
  });

  it("reports a connection that ends by itself", async () => {
    await connectCallMedia(connection, microphone, onDropped);

    livekit.handlers.get("disconnected")!();

    expect(onDropped).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalled();
  });

  it("releases the microphone when connecting fails", async () => {
    livekit.room.connect.mockRejectedValue(new Error("unreachable"));

    await expect(connectCallMedia(connection, microphone, onDropped)).rejects.toThrow(
      "unreachable",
    );

    expect(release).toHaveBeenCalled();
    expect(onDropped).not.toHaveBeenCalled();
  });

  describe("signals", () => {
    it("reports who is speaking", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("activeSpeakersChanged", [remote("bora")]);
      expect([...lastSignals().speaking]).toEqual(["bora"]);

      emit("activeSpeakersChanged", []);
      expect(lastSignals().speaking.size).toBe(0);
    });

    it("tracks the remote microphone's mute state only", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);
      onSignals.mockClear();
      const bora = remote("bora");

      emit("trackMuted", { source: "camera" }, bora);
      expect(onSignals).not.toHaveBeenCalled();

      emit("trackMuted", { source: "microphone" }, bora);
      expect([...lastSignals().remoteMuted]).toEqual(["bora"]);

      emit("trackUnmuted", { source: "microphone" }, bora);
      expect(lastSignals().remoteMuted.size).toBe(0);
    });

    it("reports the local microphone's mute apart from the peers'", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("trackMuted", { source: "microphone" }, livekit.room.localParticipant);
      expect(lastSignals().localMuted).toBe(true);
      expect(lastSignals().remoteMuted.size).toBe(0);

      emit("trackUnmuted", { source: "microphone" }, livekit.room.localParticipant);
      expect(lastSignals().localMuted).toBe(false);
    });

    it("lists devices without Chromium's aliases and refreshes them on change", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);
      const ids = (kind: "audioinput" | "audiooutput") =>
        lastSignals().devices[kind].map((item: MediaDeviceInfo) => item.deviceId);

      expect(ids("audioinput")).toEqual(["built-in", "headset"]);
      expect(ids("audiooutput")).toEqual(["speakers", "headset-out"]);
      expect(livekit.getLocalDevices).toHaveBeenCalledWith("audioinput", false);

      listDevices({ audioinput: ["built-in"] });
      emit("mediaDevicesChanged");

      await vi.waitFor(() => expect(ids("audioinput")).toEqual(["built-in"]));
    });

    it("reports the device in use", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("activeDeviceChanged", "audioinput", "headset");
      emit("activeDeviceChanged", "audiooutput", "speakers");
      emit("activeDeviceChanged", "videoinput", "camera");

      expect(lastSignals().activeDevices).toEqual({
        audioinput: "headset",
        audiooutput: "speakers",
      });
    });

    it.each([true, false])("reports speaker selection support as %s", async (supported) => {
      livekit.supportsAudioOutputSelection.mockReturnValue(supported);

      await connectCallMedia(connection, microphone, onDropped, onSignals);

      expect(lastSignals().canSelectSpeaker).toBe(supported);
    });

    it("reads a peer who was muted before this tab joined", async () => {
      livekit.room.remoteParticipants.set("bora", remote("bora", true));

      await connectCallMedia(connection, microphone, onDropped, onSignals);

      expect([...lastSignals().remoteMuted]).toEqual(["bora"]);
    });

    it("reads the mute state of a peer who joins or subscribes later", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("participantConnected", remote("bora", true));
      expect([...lastSignals().remoteMuted]).toEqual(["bora"]);

      livekit.handlers.get("subscribed")!(remoteAudio(), {}, remote("bora", false));
      expect(lastSignals().remoteMuted.size).toBe(0);
    });

    it("forgets a participant who leaves", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);
      const bora = remote("bora");
      emit("trackMuted", { source: "microphone" }, bora);
      emit("activeSpeakersChanged", [bora]);

      emit("participantDisconnected", bora);

      expect(lastSignals().speaking.size).toBe(0);
      expect(lastSignals().remoteMuted.size).toBe(0);
    });

    it("reports only this tab's connection quality", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);
      onSignals.mockClear();

      emit("connectionQualityChanged", "poor", remote("bora"));
      expect(onSignals).not.toHaveBeenCalled();

      emit("connectionQualityChanged", "poor", livekit.room.localParticipant);
      expect(lastSignals().quality).toBe("poor");
    });

    it("reports reconnecting until the connection recovers", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("reconnecting");
      expect(lastSignals().reconnecting).toBe(true);

      emit("reconnected");
      expect(lastSignals().reconnecting).toBe(false);
    });

    it("reports nothing after disconnecting", async () => {
      const session = await connectCallMedia(connection, microphone, onDropped, onSignals);
      await session.disconnect();
      onSignals.mockClear();

      emit("activeSpeakersChanged", [remote("bora")]);

      expect(onSignals).not.toHaveBeenCalled();
    });
  });

  describe("screen share signals", () => {
    const screen = { source: "screen_share" };

    beforeEach(() => {
      // happy-dom's MediaStream does not keep the tracks it is given.
      vi.stubGlobal(
        "MediaStream",
        class {
          constructor(readonly tracks: unknown[]) {}
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function connect() {
      await connectCallMedia(connection, microphone, onDropped, onSignals);
    }

    it("reports the peer's screen as a stream", async () => {
      await connect();
      const track = remoteScreen();

      emit("subscribed", track, screen, remote("bora"));

      expect(lastSignals().remoteScreen.userId).toBe("bora");
      expect(lastSignals().remoteScreen.stream.tracks).toEqual([track.mediaStreamTrack]);
    });

    it("clears the screen only when its own track goes away", async () => {
      await connect();
      const track = remoteScreen();
      emit("subscribed", track, screen, remote("bora"));

      emit("unsubscribed", remoteAudio(), {}, remote("bora"));
      expect(lastSignals().remoteScreen).not.toBeNull();

      emit("unsubscribed", track, screen, remote("bora"));
      expect(lastSignals().remoteScreen).toBeNull();
    });

    it("keeps the later share shown when an earlier one stops", async () => {
      await connect();
      const earlier = remoteScreen();
      const later = remoteScreen();
      emit("subscribed", earlier, screen, remote("bora"));
      emit("subscribed", later, screen, remote("cem"));
      expect(lastSignals().remoteScreen.userId).toBe("cem");

      emit("unsubscribed", earlier, screen, remote("bora"));

      expect(lastSignals().remoteScreen.userId).toBe("cem");
    });

    it("returns to an earlier share when the later one stops", async () => {
      await connect();
      const later = remoteScreen();
      emit("subscribed", remoteScreen(), screen, remote("bora"));
      const { stream } = lastSignals().remoteScreen;
      emit("subscribed", later, screen, remote("cem"));

      emit("participantDisconnected", remote("cem"));

      expect(lastSignals().remoteScreen).toEqual({ userId: "bora", stream });
    });

    it("clears the screen of a participant who leaves", async () => {
      await connect();
      emit("subscribed", remoteScreen(), screen, remote("bora"));

      emit("participantDisconnected", remote("bora"));

      expect(lastSignals().remoteScreen).toBeNull();
    });

    it("plays shared audio like any remote audio", async () => {
      await connect();
      const track = remoteAudio();

      emit("subscribed", track, { source: "screen_share_audio" }, remote("bora"));
      expect(document.body.contains(track.player)).toBe(true);
      expect(onSignals.mock.calls.some(([next]) => next.remoteScreen)).toBe(false);

      emit("unsubscribed", track, { source: "screen_share_audio" }, remote("bora"));
      expect(document.body.contains(track.player)).toBe(false);
    });

    it("does not read muted shared audio as a muted peer", async () => {
      await connect();
      onSignals.mockClear();

      emit("trackMuted", { source: "screen_share_audio" }, remote("bora"));

      expect(onSignals).not.toHaveBeenCalled();
    });

    it("follows whether this tab's screen is published", async () => {
      await connect();
      onSignals.mockClear();

      emit("localTrackPublished", { source: "microphone" });
      expect(onSignals).not.toHaveBeenCalled();

      emit("localTrackPublished", screen);
      expect(lastSignals().localSharing).toBe(true);

      emit("localTrackUnpublished", screen);
      expect(lastSignals().localSharing).toBe(false);
    });
  });

  describe("camera signals", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "MediaStream",
        class {
          constructor(readonly tracks: unknown[]) {}
        },
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function connect() {
      const session = await connectCallMedia(connection, microphone, onDropped, onSignals);
      onSignals.mockClear();
      return session;
    }

    function remoteCamera(isMuted = false) {
      const track = { kind: "video", mediaStreamTrack: { kind: "video" }, detach: () => [] };
      return { track, publication: { source: "camera", isMuted, track, setEnabled: vi.fn() } };
    }

    function present(identity: string, publication: object) {
      const participant = { ...remote(identity), getTrackPublication: () => publication };
      livekit.room.remoteParticipants.set(identity, participant);
    }

    it("receives no camera until it is on screen", async () => {
      await connect();
      const { track, publication } = remoteCamera();

      emit("subscribed", track, publication, remote("bora"));

      expect(publication.setEnabled).toHaveBeenCalledWith(false);
      expect(lastSignals().cameras.has("bora")).toBe(true);
    });

    it("receives the cameras on screen and pauses the others without touching signals", async () => {
      const session = await connect();
      const bora = remoteCamera();
      const cem = remoteCamera();
      present("bora", bora.publication);
      present("cem", cem.publication);
      emit("subscribed", bora.track, bora.publication, remote("bora"));
      onSignals.mockClear();

      session.setVisibleCameras(new Set(["bora"]));
      expect(bora.publication.setEnabled).toHaveBeenLastCalledWith(true);
      expect(cem.publication.setEnabled).toHaveBeenLastCalledWith(false);

      session.setVisibleCameras(new Set());
      expect(bora.publication.setEnabled).toHaveBeenLastCalledWith(false);
      expect(onSignals).not.toHaveBeenCalled();
    });

    it("applies the cameras on screen to one subscribed later", async () => {
      const session = await connect();
      session.setVisibleCameras(new Set(["bora"]));
      const { track, publication } = remoteCamera();

      emit("subscribed", track, publication, remote("bora"));

      expect(publication.setEnabled).toHaveBeenCalledWith(true);
    });

    it("leaves an unsubscribed publication alone", async () => {
      const session = await connect();
      const publication = { source: "camera", track: undefined, setEnabled: vi.fn() };
      present("bora", publication);

      session.setVisibleCameras(new Set(["bora"]));

      expect(publication.setEnabled).not.toHaveBeenCalled();
    });

    it("reports a peer's camera as a stream", async () => {
      await connect();
      const { track, publication } = remoteCamera();

      emit("subscribed", track, publication, remote("bora"));

      expect(lastSignals().cameras.get("bora").tracks).toEqual([track.mediaStreamTrack]);
      expect(lastSignals().localCamera).toBe(false);
      expect(lastSignals().remoteScreen).toBeNull();
    });

    it("waits for a camera subscribed while muted to be unmuted", async () => {
      await connect();
      const { track, publication } = remoteCamera(true);

      emit("subscribed", track, publication, remote("bora"));
      expect(onSignals).not.toHaveBeenCalled();

      publication.isMuted = false;
      emit("trackUnmuted", publication, remote("bora"));
      expect(lastSignals().cameras.has("bora")).toBe(true);
    });

    it("drops the stream while the camera is muted", async () => {
      await connect();
      const { track, publication } = remoteCamera();
      emit("subscribed", track, publication, remote("bora"));

      publication.isMuted = true;
      emit("trackMuted", publication, remote("bora"));
      expect(lastSignals().cameras.has("bora")).toBe(false);

      publication.isMuted = false;
      emit("trackUnmuted", publication, remote("bora"));
      expect(lastSignals().cameras.has("bora")).toBe(true);
    });

    it.each([
      [
        "its track is unsubscribed",
        ({ track, publication }: ReturnType<typeof remoteCamera>) =>
          emit("unsubscribed", track, publication, remote("bora")),
      ],
      ["its owner leaves", () => emit("participantDisconnected", remote("bora"))],
    ])("forgets a camera when %s", async (_case, end) => {
      await connect();
      const camera = remoteCamera();
      emit("subscribed", camera.track, camera.publication, remote("bora"));

      end(camera);

      expect(lastSignals().cameras.has("bora")).toBe(false);
    });

    it("keeps microphone mute state apart from the camera's", async () => {
      await connect();
      const { publication } = remoteCamera(true);

      emit("trackMuted", publication, remote("bora"));
      emit("trackMuted", publication, livekit.room.localParticipant);

      expect(onSignals).not.toHaveBeenCalled();
    });
  });

  describe("camera", () => {
    const capture = livekit.createLocalVideoTrack;
    const { publishTrack, unpublishTrack } = livekit.room.localParticipant;

    beforeEach(() => {
      vi.stubGlobal(
        "MediaStream",
        class {
          constructor(readonly tracks: unknown[]) {}
        },
      );
      capture.mockReset();
      unpublishTrack.mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    // Mirrors LiveKit: mute and unmute report through the room, and unmute reopens the device.
    function camera() {
      const listeners = new Map<string, () => void>();
      const publication = { source: "camera", isMuted: false, track: undefined as unknown };
      const report = (event: string) => emit(event, publication, livekit.room.localParticipant);
      const track = {
        mediaStreamTrack: { id: "first" },
        stop: vi.fn(),
        on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
        mute: vi.fn(async () => {
          publication.isMuted = true;
          report("trackMuted");
        }),
        unmute: vi.fn(async () => {
          track.mediaStreamTrack = { id: "reopened" };
          listeners.get("restarted")?.();
          publication.isMuted = false;
          report("trackUnmuted");
        }),
      };
      publication.track = track;
      capture.mockResolvedValue(track);
      const restart = () => {
        track.mediaStreamTrack = { id: "restarted" };
        listeners.get("restarted")!();
      };
      return { track, publication, restart };
    }

    async function connect() {
      const session = await connectCallMedia(connection, microphone, onDropped, onSignals);
      publishTrack.mockClear();
      publishTrack.mockImplementation(async (track: { mediaStreamTrack: unknown }) => {
        const publication = { source: "camera", isMuted: false, track };
        emit("localTrackPublished", publication, livekit.room.localParticipant);
        return publication;
      });
      return session;
    }

    function ownStream() {
      return lastSignals().cameras.get("ada")?.tracks;
    }

    it("publishes a camera on the first time it is turned on", async () => {
      const { track } = camera();
      const session = await connect();
      expect(capture).not.toHaveBeenCalled();

      await session.setCamera(true);

      expect(publishTrack).toHaveBeenCalledWith(track, { source: "camera" });
      expect(lastSignals().localCamera).toBe(true);
      expect(ownStream()).toEqual([track.mediaStreamTrack]);
    });

    it("stops the device when turned off and reuses the publication when turned on", async () => {
      const { track } = camera();
      const session = await connect();
      await session.setCamera(true);

      await session.setCamera(false);
      expect(track.mute).toHaveBeenCalledTimes(1);
      expect(lastSignals().localCamera).toBe(false);
      expect(ownStream()).toBeUndefined();

      await session.setCamera(true);
      expect(track.unmute).toHaveBeenCalledTimes(1);
      expect(capture).toHaveBeenCalledTimes(1);
      expect(publishTrack).toHaveBeenCalledTimes(1);
      expect(ownStream()).toEqual([{ id: "reopened" }]);
    });

    it("shows the camera as off when LiveKit mutes a lost device", async () => {
      const { track } = camera();
      const session = await connect();
      await session.setCamera(true);

      await track.mute();

      expect(lastSignals().localCamera).toBe(false);
    });

    it("follows a camera that LiveKit reopened on a new media track", async () => {
      const { restart } = camera();
      const session = await connect();
      await session.setCamera(true);

      restart();

      expect(ownStream()).toEqual([{ id: "restarted" }]);
    });

    it("ignores a reopened camera that is off", async () => {
      const { restart } = camera();
      const session = await connect();
      await session.setCamera(true);
      await session.setCamera(false);

      restart();

      expect(lastSignals().localCamera).toBe(false);
    });

    it("does nothing when turned off before it was ever on", async () => {
      const session = await connect();

      await session.setCamera(false);

      expect(capture).not.toHaveBeenCalled();
    });

    it.each(["NotAllowedError", "NotFoundError", "NotReadableError"])(
      "reports a %s capture as a camera error",
      async (name) => {
        const session = await connect();
        capture.mockRejectedValue(new DOMException("no camera", name));

        await expect(session.setCamera(true)).rejects.toBeInstanceOf(CameraError);

        expect(publishTrack).not.toHaveBeenCalled();
        expect(onDropped).not.toHaveBeenCalled();
      },
    );

    it("leaves nothing captured when the publish is refused", async () => {
      const { track } = camera();
      const session = await connect();
      publishTrack.mockRejectedValueOnce(new Error("insufficient permissions"));

      await expect(session.setCamera(true)).rejects.toBeInstanceOf(CameraError);

      expect(unpublishTrack).toHaveBeenCalledWith(track);
      expect(track.stop).toHaveBeenCalled();

      await session.setCamera(true);
      expect(capture).toHaveBeenCalledTimes(2);
    });

    it("reports a camera that does not reopen", async () => {
      const { track } = camera();
      const session = await connect();
      await session.setCamera(true);
      await session.setCamera(false);
      track.unmute.mockRejectedValueOnce(new DOMException("busy", "NotReadableError"));

      await expect(session.setCamera(true)).rejects.toBeInstanceOf(CameraError);

      expect(lastSignals().localCamera).toBe(false);
    });

    it("ignores a failure to turn off", async () => {
      const { track } = camera();
      const session = await connect();
      await session.setCamera(true);
      track.mute.mockRejectedValueOnce(new Error("busy"));

      await expect(session.setCamera(false)).resolves.toBeUndefined();
    });

    it.each([
      ["hang-up while on", false, async (session: CallMediaSession) => session.disconnect()],
      ["a dropped connection", false, async () => emit("disconnected")],
      ["hang-up while off", true, async (session: CallMediaSession) => session.disconnect()],
    ])("stops the camera on %s", async (_case, off, end) => {
      const { track } = camera();
      const session = await connect();
      await session.setCamera(true);
      if (off) {
        await session.setCamera(false);
      }
      expect(track.stop).not.toHaveBeenCalled();

      await end(session);

      expect(track.stop).toHaveBeenCalled();
    });

    it("drops a camera granted after the call ended", async () => {
      const { track } = camera();
      let grant: (value: unknown) => void = () => undefined;
      capture.mockReturnValue(
        new Promise((resolve) => {
          grant = resolve;
        }),
      );
      const session = await connect();
      const starting = session.setCamera(true);
      await session.disconnect();

      grant(track);
      await starting;

      expect(track.stop).toHaveBeenCalled();
      expect(publishTrack).not.toHaveBeenCalled();
    });

    it("stops at once and stays quiet when the call ends during publishing", async () => {
      const { track } = camera();
      let refuse: (error: Error) => void = () => undefined;
      const session = await connect();
      publishTrack.mockReturnValue(
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
      );
      const starting = session.setCamera(true);
      await vi.waitFor(() => expect(publishTrack).toHaveBeenCalled());

      await session.disconnect();
      expect(track.stop).toHaveBeenCalled();

      refuse(new Error("timed out"));
      await expect(starting).resolves.toBeUndefined();
    });

    it("stops a camera that reopens after the call ended", async () => {
      const { track } = camera();
      let reopen: () => void = () => undefined;
      const session = await connect();
      await session.setCamera(true);
      await session.setCamera(false);
      track.unmute.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          reopen = resolve;
        }),
      );
      const starting = session.setCamera(true);
      await session.disconnect();

      reopen();
      await starting;

      expect(track.stop).toHaveBeenCalled();
    });

    it("captures nothing after the call ended", async () => {
      const session = await connect();
      await session.disconnect();

      await session.setCamera(true);

      expect(capture).not.toHaveBeenCalled();
    });
  });

  describe("screen share", () => {
    const capture = livekit.createLocalScreenTracks;
    const { publishTrack, unpublishTrack, setScreenShareEnabled } = livekit.room.localParticipant;
    const video = { source: "screen_share", stop: vi.fn() };
    const audio = { source: "screen_share_audio", stop: vi.fn() };

    beforeEach(() => {
      capture.mockReset().mockResolvedValue([video, audio]);
      unpublishTrack.mockReset().mockResolvedValue(undefined);
      setScreenShareEnabled.mockReset().mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function connect() {
      const session = await connectCallMedia(connection, microphone, onDropped, onSignals);
      publishTrack.mockClear();
      return session;
    }

    it("captures tab audio without the panel tab or system audio", async () => {
      const session = await connect();

      await session.startScreenShare();

      expect(capture).toHaveBeenCalledWith({
        audio: true,
        selfBrowserSurface: "exclude",
        systemAudio: "exclude",
        suppressLocalAudioPlayback: false,
      });
    });

    it("requests the capture before yielding, within the user action", async () => {
      const session = await connect();

      const starting = session.startScreenShare();

      expect(capture).toHaveBeenCalledTimes(1);
      await starting;
    });

    it("publishes the screen and its audio", async () => {
      const session = await connect();

      await session.startScreenShare();

      expect(publishTrack.mock.calls).toEqual([[video], [audio]]);
    });

    it("stays quiet when the picker is dismissed", async () => {
      capture.mockRejectedValue(new DOMException("dismissed", "NotAllowedError"));
      const session = await connect();

      await expect(session.startScreenShare()).resolves.toBeUndefined();
      expect(publishTrack).not.toHaveBeenCalled();
    });

    it("reports any other capture failure as a screen share error", async () => {
      capture.mockRejectedValue(new DOMException("no source", "NotReadableError"));
      const session = await connect();

      await expect(session.startScreenShare()).rejects.toBeInstanceOf(ScreenShareError);
      expect(onDropped).not.toHaveBeenCalled();
    });

    it("leaves nothing shared or captured when one track cannot be published", async () => {
      const session = await connect();
      publishTrack.mockImplementation(async (track: unknown) => {
        if (track === audio) {
          throw new Error("refused");
        }
        return livekit.publication;
      });

      await expect(session.startScreenShare()).rejects.toBeInstanceOf(ScreenShareError);

      expect(unpublishTrack.mock.calls).toEqual([[video], [audio]]);
      expect(video.stop).toHaveBeenCalled();
      expect(audio.stop).toHaveBeenCalled();
    });

    it("stops the share", async () => {
      const session = await connect();

      await session.stopScreenShare();

      expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
    });

    it.each([
      ["hang-up", async (session: CallMediaSession) => session.disconnect()],
      ["a dropped connection", async () => emit("disconnected")],
    ])("stops the capture on %s", async (_case, end) => {
      const session = await connect();
      await session.startScreenShare();
      expect(video.stop).not.toHaveBeenCalled();

      await end(session);

      expect(video.stop).toHaveBeenCalled();
      expect(audio.stop).toHaveBeenCalled();
    });

    it("drops a surface picked after the call ended", async () => {
      let pick: (tracks: unknown[]) => void = () => undefined;
      capture.mockReturnValue(
        new Promise((resolve) => {
          pick = resolve;
        }),
      );
      const session = await connect();
      const starting = session.startScreenShare();
      await session.disconnect();

      pick([video, audio]);
      await starting;

      expect(video.stop).toHaveBeenCalled();
      expect(audio.stop).toHaveBeenCalled();
      expect(publishTrack).not.toHaveBeenCalled();
    });

    it("stops at once and stays quiet when the call ends during publishing", async () => {
      let refuse: (error: Error) => void = () => undefined;
      const session = await connect();
      publishTrack.mockReturnValue(
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
      );
      const starting = session.startScreenShare();
      await vi.waitFor(() => expect(publishTrack).toHaveBeenCalledTimes(2));

      await session.disconnect();
      expect(video.stop).toHaveBeenCalled();
      expect(audio.stop).toHaveBeenCalled();

      refuse(new Error("timed out"));
      await expect(starting).resolves.toBeUndefined();
    });

    it("captures nothing after the call ended", async () => {
      const session = await connect();
      await session.disconnect();

      await session.startScreenShare();

      expect(capture).not.toHaveBeenCalled();
    });

    describe("with one share at a time", () => {
      const published = { source: "screen_share" };

      function liveTrack(source: string) {
        const mediaStreamTrack = { readyState: "live" };
        const stop = vi.fn(() => {
          mediaStreamTrack.readyState = "ended";
        });
        return { source, mediaStreamTrack, stop };
      }

      let shared: ReturnType<typeof liveTrack>[];

      beforeEach(() => {
        shared = [liveTrack("screen_share"), liveTrack("screen_share_audio")];
        capture.mockResolvedValue(shared);
        vi.stubGlobal(
          "MediaStream",
          class {
            constructor(readonly tracks: unknown[]) {}
          },
        );
      });

      async function connectExclusive(exclusiveShare = true) {
        const session = await connectCallMedia(
          connection,
          microphone,
          onDropped,
          onSignals,
          undefined,
          undefined,
          { exclusiveShare },
        );
        publishTrack.mockClear();
        return session;
      }

      const takeOver = (source = "screen_share") =>
        emit("trackPublished", { source }, remote("cem"));
      const replacedBy = () => lastSignals().shareReplacedBy;

      it("stops this tab's share when another participant starts one", async () => {
        const session = await connectExclusive();
        await session.startScreenShare();

        takeOver();
        await vi.waitFor(() => expect(shared[1]!.stop).toHaveBeenCalled());

        expect(unpublishTrack.mock.calls).toEqual([[shared[0]], [shared[1]]]);
        expect(shared[0]!.stop).toHaveBeenCalled();
        expect(replacedBy()).toBe("cem");
      });

      it("lets both share in a private call", async () => {
        const session = await connectExclusive(false);
        await session.startScreenShare();

        takeOver();

        expect(unpublishTrack).not.toHaveBeenCalled();
        expect(shared[0]!.stop).not.toHaveBeenCalled();
        expect(replacedBy()).toBeNull();
      });

      it.each(["camera", "microphone", "screen_share_audio"])(
        "ignores a new %s publication",
        async (source) => {
          const session = await connectExclusive();
          await session.startScreenShare();

          takeOver(source);

          expect(unpublishTrack).not.toHaveBeenCalled();
        },
      );

      it("says nothing when this tab is not sharing", async () => {
        await connectExclusive();

        takeOver();

        expect(onSignals.mock.calls.every(([next]) => next.shareReplacedBy === null)).toBe(true);
      });

      it("says nothing after the user stopped the share", async () => {
        const session = await connectExclusive();
        await session.startScreenShare();
        for (const track of shared) {
          track.stop();
        }

        takeOver();

        expect(replacedBy()).toBeNull();
        expect(unpublishTrack).not.toHaveBeenCalled();
      });

      it("takes back a share that is still being published", async () => {
        const session = await connectExclusive();
        let accept: () => void = () => undefined;
        publishTrack.mockReturnValue(
          new Promise<void>((resolve) => {
            accept = resolve;
          }),
        );
        const starting = session.startScreenShare();
        await vi.waitFor(() => expect(publishTrack).toHaveBeenCalledTimes(2));
        takeOver();
        unpublishTrack.mockClear();

        accept();
        await starting;

        expect(unpublishTrack.mock.calls).toEqual([[shared[0]], [shared[1]]]);
        expect(replacedBy()).toBe("cem");
      });

      it("stays quiet when a publish fails because the share was taken over", async () => {
        const session = await connectExclusive();
        let refuse: (error: Error) => void = () => undefined;
        publishTrack.mockReturnValue(
          new Promise((_resolve, reject) => {
            refuse = reject;
          }),
        );
        const starting = session.startScreenShare();
        await vi.waitFor(() => expect(publishTrack).toHaveBeenCalledTimes(2));
        takeOver();

        refuse(new Error("track ended"));

        await expect(starting).resolves.toBeUndefined();
      });

      it.each([
        ["the replacing share stops", async () => emit("participantDisconnected", remote("cem"))],
        [
          "this tab shares again",
          async (session: CallMediaSession) => {
            capture.mockResolvedValue([liveTrack("screen_share")]);
            await session.startScreenShare();
          },
        ],
      ])("drops the notice once %s", async (_case, next) => {
        const session = await connectExclusive();
        await session.startScreenShare();
        takeOver();
        emit("subscribed", remoteScreen(), published, remote("cem"));
        expect(replacedBy()).toBe("cem");

        await next(session);

        expect(replacedBy()).toBeNull();
      });
    });

    it.each([
      ["with screen capture", { mediaDevices: { getDisplayMedia: vi.fn() } }, true],
      ["without screen capture", { mediaDevices: {} }, false],
      ["on an insecure origin", {}, false],
    ])("detects a browser %s", (_case, browser, supported) => {
      vi.stubGlobal("navigator", browser);

      expect(supportsScreenShare()).toBe(supported);
    });
  });

  describe("devices", () => {
    const busy = new DOMException("busy", "NotReadableError");
    const switched = () => livekit.room.switchActiveDevice.mock.calls;

    async function connect(outputDeviceId?: string) {
      return connectCallMedia(connection, microphone, onDropped, onSignals, outputDeviceId);
    }

    it("starts on a stored speaker that is present", async () => {
      const { Room } = await import("livekit-client");

      await connect("headset-out");

      expect(Room).toHaveBeenCalledWith({
        disconnectOnPageLeave: false,
        audioOutput: { deviceId: "headset-out" },
      });
    });

    it.each([
      ["missing", true, "unplugged"],
      ["unsupported", false, "headset-out"],
    ])("ignores a stored speaker that is %s", async (_case, supported, id) => {
      const { Room } = await import("livekit-client");
      livekit.supportsAudioOutputSelection.mockReturnValue(supported);

      await connect(id);

      expect(Room).toHaveBeenCalledWith({ disconnectOnPageLeave: false });
    });

    it.each(["audioinput", "audiooutput"] as const)("switches the %s device", async (kind) => {
      const session = await connect();

      await session.switchDevice(kind, "chosen");

      expect(switched()).toEqual([[kind, "chosen"]]);
    });

    it("takes the first device as default where there is no default entry", async () => {
      listDevices({ audioinput: ["built-in", "headset"] });
      const session = await connect();

      await session.switchDevice("audioinput", "default");

      expect(switched()).toEqual([["audioinput", "built-in"]]);
    });

    it("returns to the previous microphone when the new one does not open", async () => {
      const session = await connect();
      livekit.room.getActiveDevice.mockReturnValue("built-in");
      livekit.room.switchActiveDevice.mockRejectedValueOnce(busy);

      await expect(session.switchDevice("audioinput", "headset")).rejects.toMatchObject({
        name: "AudioDeviceError",
        kind: "audioinput",
      });

      expect(switched()).toEqual([
        ["audioinput", "headset"],
        ["audioinput", "built-in"],
      ]);
      expect(livekit.publication.mute).not.toHaveBeenCalled();
    });

    it("mutes when the previous microphone does not open either", async () => {
      const session = await connect();
      livekit.room.switchActiveDevice.mockRejectedValue(busy);

      await expect(session.switchDevice("audioinput", "headset")).rejects.toBeInstanceOf(
        AudioDeviceError,
      );

      expect(livekit.publication.mute).toHaveBeenCalled();
    });

    it("returns to the previous speaker when the new one fails", async () => {
      const session = await connect();
      livekit.room.getActiveDevice.mockReturnValue("speakers");
      livekit.room.switchActiveDevice.mockRejectedValueOnce(busy);

      await expect(session.switchDevice("audiooutput", "headset-out")).rejects.toMatchObject({
        name: "AudioDeviceError",
        kind: "audiooutput",
      });

      expect(switched().at(-1)).toEqual(["audiooutput", "speakers"]);
    });

    it("unmutes on the default microphone when the captured one is gone", async () => {
      const session = await connect();
      livekit.publication.unmute.mockRejectedValueOnce(busy);

      await session.setMuted(false);

      expect(switched()).toEqual([["audioinput", "default"]]);
      expect(livekit.publication.unmute).toHaveBeenCalledTimes(2);
    });

    it("reports an unmute that finds no microphone", async () => {
      const session = await connect();
      livekit.publication.unmute.mockRejectedValue(busy);

      await expect(session.setMuted(false)).rejects.toBeInstanceOf(MicrophoneUnavailableError);
    });

    it("keeps the previous microphone when one chosen while muted does not open", async () => {
      const session = await connect();
      livekit.room.getActiveDevice.mockReturnValue("built-in");
      livekit.publication.isMuted = true;
      await session.switchDevice("audioinput", "headset");
      livekit.publication.unmute.mockRejectedValueOnce(busy);

      await expect(session.setMuted(false)).rejects.toBeInstanceOf(AudioDeviceError);

      expect(switched().at(-1)).toEqual(["audioinput", "built-in"]);
      expect(livekit.publication.unmute).toHaveBeenCalledTimes(1);
    });

    it("releases a microphone opened by a switch that outlives the call", async () => {
      const session = await connect();
      let opened: () => void = () => undefined;
      livekit.room.switchActiveDevice.mockReturnValue(
        new Promise<void>((resolve) => {
          opened = resolve;
        }),
      );
      const switching = session.switchDevice("audioinput", "headset");
      await vi.waitFor(() => expect(switched()).toHaveLength(1));
      await session.disconnect();
      release.mockClear();

      opened();
      await switching;

      expect(release).toHaveBeenCalled();
    });

    it("does nothing after the call ended", async () => {
      const session = await connect();
      await session.disconnect();

      await session.switchDevice("audioinput", "headset");
      await session.setMuted(false);

      expect(switched()).toEqual([]);
      expect(livekit.publication.unmute).not.toHaveBeenCalled();
    });
  });

  describe("noise processing", () => {
    const suppressed = { noiseSuppression: true, noiseGate: false, gateMode: "auto" } as const;
    const steps: string[] = [];
    const track = {
      restartTrack: vi.fn(),
      setProcessor: vi.fn(),
      stopProcessor: vi.fn(),
      getDeviceId: vi.fn(),
    };
    const processedMicrophone = { track: track as unknown as CallMicrophone["track"], release };
    const busy = new DOMException("busy", "NotReadableError");

    function connect(settings: Partial<CallAudioSettings> = {}) {
      return connectCallMedia(connection, processedMicrophone, onDropped, onSignals, undefined, {
        ...suppressed,
        ...settings,
      });
    }

    function filtersOf(options: { noiseSuppression: boolean }) {
      return options.noiseSuppression ? "browser" : "panel";
    }

    function processor() {
      return noise.processors.at(-1)!;
    }

    beforeEach(() => {
      steps.length = 0;
      noise.processors.length = 0;
      noise.loadNoiseAssets.mockReset().mockResolvedValue(new ArrayBuffer(8));
      track.restartTrack.mockReset().mockImplementation(async (options) => {
        steps.push(`capture:${filtersOf(options)}`);
      });
      track.setProcessor.mockReset().mockImplementation(async () => {
        steps.push("attach");
      });
      track.stopProcessor.mockReset().mockImplementation(async () => {
        steps.push("detach");
      });
      track.getDeviceId.mockReset().mockResolvedValue("built-in");
      livekit.publication.mute.mockResolvedValue(undefined);
    });

    it("attaches the processor after publishing, with the stored gate", async () => {
      await connect({ noiseGate: true, gateMode: "manual", gateLevel: 70 });

      expect(track.setProcessor).toHaveBeenCalledWith(processor());
      expect(livekit.room.localParticipant.publishTrack.mock.invocationCallOrder[0]).toBeLessThan(
        track.setProcessor.mock.invocationCallOrder[0]!,
      );
      expect(processor().gate).toEqual({ on: true, level: 70 });
      expect(lastSignals().processing).toBe("active");
    });

    it("loads the model while connecting", async () => {
      await connect();

      expect(noise.loadNoiseAssets.mock.invocationCallOrder[0]).toBeLessThan(
        livekit.room.connect.mock.invocationCallOrder[0]!,
      );
    });

    it("loads nothing while noise suppression is off", async () => {
      await connect({ noiseSuppression: false });

      expect(noise.loadNoiseAssets).not.toHaveBeenCalled();
      expect(track.setProcessor).not.toHaveBeenCalled();
      expect(lastSignals().processing).toBe("off");
    });

    it("falls back to the browser filters when the processor does not start", async () => {
      track.setProcessor.mockRejectedValueOnce(new Error("no worklet"));

      await connect();

      expect(steps).toEqual(["capture:browser"]);
      expect(processor().destroy).toHaveBeenCalled();
      expect(lastSignals().processing).toBe("unavailable");
    });

    it("falls back when the model does not load", async () => {
      noise.loadNoiseAssets.mockRejectedValue(new Error("offline"));

      await connect();

      expect(noise.createNoiseProcessor).not.toHaveBeenCalled();
      expect(steps).toEqual(["capture:browser"]);
      expect(lastSignals().processing).toBe("unavailable");
    });

    it("turns noise suppression off on the device in use", async () => {
      const session = await connect();
      livekit.room.getActiveDevice.mockReturnValue("headset");

      await session.setAudioProcessing({ ...suppressed, noiseSuppression: false });

      expect(steps).toEqual(["attach", "detach", "capture:browser"]);
      expect(track.restartTrack).toHaveBeenCalledWith(
        expect.objectContaining({ deviceId: "headset" }),
      );
      expect(lastSignals().processing).toBe("off");
    });

    it("turns noise suppression on, keeping the device of the system default", async () => {
      const session = await connect({ noiseSuppression: false });

      await session.setAudioProcessing(suppressed);

      expect(steps).toEqual(["capture:panel", "attach"]);
      expect(track.restartTrack).toHaveBeenCalledWith(
        expect.objectContaining({ deviceId: "built-in" }),
      );
      expect(lastSignals().processing).toBe("active");
    });

    it("changes the gate without capturing again", async () => {
      const session = await connect();

      await session.setAudioProcessing({
        ...suppressed,
        noiseGate: true,
        gateMode: "manual",
        gateLevel: 30,
      });

      expect(processor().configure).toHaveBeenCalledWith({ on: true, level: 30 });
      expect(track.restartTrack).not.toHaveBeenCalled();
    });

    it("keeps suppression on when the microphone does not reopen without it", async () => {
      const session = await connect();
      track.restartTrack.mockImplementationOnce(async () => {
        steps.push("capture:fails");
        throw busy;
      });

      await expect(
        session.setAudioProcessing({ ...suppressed, noiseSuppression: false }),
      ).rejects.toMatchObject({ name: "AudioDeviceError", kind: "audioinput" });

      expect(steps).toEqual(["attach", "detach", "capture:fails", "capture:panel", "attach"]);
      expect(lastSignals().processing).toBe("active");
    });

    it("mutes when no capture opens", async () => {
      const session = await connect({ noiseSuppression: false });
      track.restartTrack.mockRejectedValue(busy);

      await expect(session.setAudioProcessing(suppressed)).rejects.toBeInstanceOf(AudioDeviceError);

      expect(livekit.publication.mute).toHaveBeenCalled();
      expect(track.setProcessor).not.toHaveBeenCalled();
    });

    it("falls back when the processing stops working during the call", async () => {
      await connect();

      processor().onFailure();

      await vi.waitFor(() => expect(lastSignals().processing).toBe("unavailable"));
      expect(steps).toEqual(["attach", "detach", "capture:browser"]);
    });

    it("ignores changes once the processing is unavailable", async () => {
      track.setProcessor.mockRejectedValueOnce(new Error("no worklet"));
      const session = await connect();
      track.restartTrack.mockClear();

      await session.setAudioProcessing({ ...suppressed, noiseSuppression: false });
      await session.setAudioProcessing({ ...suppressed, noiseGate: true });

      expect(track.restartTrack).not.toHaveBeenCalled();
      expect(lastSignals().processing).toBe("unavailable");
    });

    it("reads the input level only while processing", async () => {
      const session = await connect();

      expect(session.readInputLevel()).toBe(42);

      await session.setAudioProcessing({ ...suppressed, noiseSuppression: false });

      expect(session.readInputLevel()).toBeNull();
    });

    it("switches the microphone only after a processing change settles", async () => {
      const session = await connect({ noiseSuppression: false });
      let captured: () => void = () => undefined;
      track.restartTrack.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          captured = resolve;
        }),
      );

      const changing = session.setAudioProcessing(suppressed);
      const switching = session.switchDevice("audioinput", "headset");
      await vi.waitFor(() => expect(track.restartTrack).toHaveBeenCalled());
      expect(livekit.room.switchActiveDevice).not.toHaveBeenCalled();

      captured();
      await Promise.all([changing, switching]);

      expect(track.setProcessor.mock.invocationCallOrder[0]).toBeLessThan(
        livekit.room.switchActiveDevice.mock.invocationCallOrder[0]!,
      );
    });

    it("releases a microphone reopened by a change that outlives the call", async () => {
      const session = await connect({ noiseSuppression: false });
      let captured: () => void = () => undefined;
      track.restartTrack.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          captured = resolve;
        }),
      );
      const changing = session.setAudioProcessing(suppressed);
      await vi.waitFor(() => expect(track.restartTrack).toHaveBeenCalled());
      await session.disconnect();
      release.mockClear();

      captured();
      await changing;

      expect(release).toHaveBeenCalled();
      expect(track.setProcessor).not.toHaveBeenCalled();
    });
  });

  describe("microphone capture", () => {
    const browserFilters = {
      echoCancellation: true,
      noiseSuppression: true,
      voiceIsolation: true,
      autoGainControl: true,
    };
    const track = { stop: vi.fn() };

    beforeEach(() => {
      livekit.createLocalAudioTrack.mockResolvedValue(track);
    });

    it("captures a LiveKit-managed track without a device id", async () => {
      const captured = await requestMicrophone(undefined, false);

      expect(livekit.createLocalAudioTrack).toHaveBeenCalledWith(browserFilters);
      expect(captured.track).toBe(track);
    });

    it("captures from the stored device", async () => {
      await requestMicrophone("headset", false);

      expect(livekit.createLocalAudioTrack).toHaveBeenCalledWith({
        ...browserFilters,
        deviceId: "headset",
      });
    });

    it("leaves denoising to the panel while noise suppression is on", async () => {
      await requestMicrophone("headset", true);

      expect(livekit.createLocalAudioTrack).toHaveBeenCalledWith({
        echoCancellation: true,
        autoGainControl: true,
        noiseSuppression: false,
        voiceIsolation: false,
        deviceId: "headset",
      });
    });

    it("stops the track on release", async () => {
      const captured = await requestMicrophone(undefined, false);

      captured.release();

      expect(track.stop).toHaveBeenCalled();
    });

    it("reports a denied or missing microphone as unavailable", async () => {
      livekit.createLocalAudioTrack.mockRejectedValue(
        new DOMException("denied", "NotAllowedError"),
      );

      await expect(requestMicrophone(undefined, false)).rejects.toBeInstanceOf(
        MicrophoneUnavailableError,
      );
    });
  });
});
