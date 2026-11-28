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
    localParticipant: { publishTrack: vi.fn() },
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
  },
  Track: { Kind: { Audio: "audio" }, Source: { Microphone: "microphone" } },
}));

const connection = { url: "wss://chat.example.com/livekit", token: "jwt" };

function remoteAudio() {
  const player = document.createElement("audio");
  return { kind: "audio", attach: () => player, detach: () => [player], player };
}

describe("call media", () => {
  const release = vi.fn();
  const microphone = { track: {} as MediaStreamTrack, release };
  const onDropped = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    livekit.handlers.clear();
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

  it("connects and publishes the granted microphone", async () => {
    await connectCallMedia(connection, microphone, onDropped);

    expect(livekit.room.connect).toHaveBeenCalledWith(connection.url, connection.token);
    expect(livekit.room.localParticipant.publishTrack).toHaveBeenCalledWith(microphone.track, {
      source: "microphone",
    });
  });

  it("plays remote audio and removes the player afterwards", async () => {
    await connectCallMedia(connection, microphone, onDropped);
    const track = remoteAudio();

    livekit.handlers.get("subscribed")!(track);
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
    livekit.handlers.get("subscribed")!(track);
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

  it("reports a denied or missing microphone as unavailable", async () => {
    const getUserMedia = vi.fn().mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    await expect(requestMicrophone()).rejects.toBeInstanceOf(MicrophoneUnavailableError);

    vi.stubGlobal("navigator", {});
    await expect(requestMicrophone()).rejects.toBeInstanceOf(MicrophoneUnavailableError);
    vi.unstubAllGlobals();
  });
});
