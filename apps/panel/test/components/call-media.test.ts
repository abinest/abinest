import { beforeEach, describe, expect, it, vi } from "vitest";

import { connectCallMedia, MicrophoneUnavailableError, requestMicrophone } from "@/lib/call-media";

const livekit = vi.hoisted(() => {
  const handlers = new Map<string, (...args: unknown[]) => void>();
  const publication = { mute: vi.fn(), unmute: vi.fn() };
  const room = {
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
    }),
    connect: vi.fn(),
    disconnect: vi.fn(),
    startAudio: vi.fn(),
    localParticipant: { identity: "ada", publishTrack: vi.fn() },
    remoteParticipants: new Map<string, unknown>(),
  };
  return { handlers, publication, room };
});

vi.mock("livekit-client", () => ({
  Room: vi.fn(function Room() {
    return livekit.room;
  }),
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
  },
  Track: {
    Kind: { Audio: "audio", Video: "video" },
    Source: { Microphone: "microphone", Camera: "camera" },
  },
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

function remoteAudio() {
  const player = document.createElement("audio");
  return { kind: "audio", attach: () => player, detach: () => [player], player };
}

describe("call media", () => {
  const release = vi.fn();
  const microphone = { track: {} as MediaStreamTrack, release };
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

    livekit.handlers.get("unsubscribed")!(track);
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
      const bora = remote("bora");

      emit("trackMuted", { source: "camera" }, bora);
      expect(onSignals).not.toHaveBeenCalled();

      emit("trackMuted", { source: "microphone" }, bora);
      expect([...lastSignals().remoteMuted]).toEqual(["bora"]);

      emit("trackUnmuted", { source: "microphone" }, bora);
      expect(lastSignals().remoteMuted.size).toBe(0);
    });

    it("ignores the local participant's own mute", async () => {
      await connectCallMedia(connection, microphone, onDropped, onSignals);

      emit("trackMuted", { source: "microphone" }, livekit.room.localParticipant);

      expect(onSignals).not.toHaveBeenCalled();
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

      emit("activeSpeakersChanged", [remote("bora")]);

      expect(onSignals).not.toHaveBeenCalled();
    });
  });

  it("reports a denied or missing microphone as unavailable", async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    await expect(requestMicrophone()).rejects.toBeInstanceOf(MicrophoneUnavailableError);

    vi.stubGlobal("navigator", {});
    await expect(requestMicrophone()).rejects.toBeInstanceOf(MicrophoneUnavailableError);
    vi.unstubAllGlobals();
  });
});
