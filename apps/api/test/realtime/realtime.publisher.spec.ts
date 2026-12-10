import { type CallView, type PluginChannelEvent } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { type Server } from "socket.io";

import { RealtimePublisher } from "../../src/realtime/realtime.publisher";

const session = { pluginId: "poker-plugin", channel: "session", roomId: "g1", key: "s1" };
const sessionName = "plugin:poker-plugin:session:g1:s1";

function fakeSocket(...rooms: string[]) {
  const joined = new Set(rooms);
  return {
    rooms: joined,
    emit: jest.fn(),
    leave: jest.fn((room: string) => {
      joined.delete(room);
    }),
  };
}

const ended = (address: object, reason: string) => [
  "event",
  { type: "plugin.channel.ended", ...address, reason },
];

describe("RealtimePublisher.emitPluginChannelEvent", () => {
  const event: PluginChannelEvent = {
    ...session,
    type: "plugin.channel.event",
    event: "vote.cast",
    data: { voterCount: 1 },
  };

  it("emits only to the channel instance", () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new RealtimePublisher();
    publisher.bind({ to } as unknown as Server);

    publisher.emitPluginChannelEvent(event);

    expect(to.mock.calls).toEqual([[sessionName]]);
    expect(emit.mock.calls).toEqual([["event", event]]);
  });
});

describe("RealtimePublisher.kickFromPluginChannel", () => {
  it("ends only that instance on that user's connections", async () => {
    const other = "plugin:poker-plugin:session:g1:s2";
    const subscribed = fakeSocket("user:u1", sessionName, other);
    const elsewhere = fakeSocket("user:u1", other);
    const fetchSockets = jest.fn().mockResolvedValue([subscribed, elsewhere]);
    const inRoom = jest.fn().mockReturnValue({ fetchSockets });
    const publisher = new RealtimePublisher();
    publisher.bind({ in: inRoom } as unknown as Server);

    await publisher.kickFromPluginChannel(session, "u1");

    expect(inRoom.mock.calls).toEqual([["user:u1"]]);
    expect(subscribed.emit.mock.calls).toEqual([ended(session, "kicked")]);
    expect([...subscribed.rooms]).toEqual(["user:u1", other]);
    expect(elsewhere.emit).not.toHaveBeenCalled();
    expect(elsewhere.leave).not.toHaveBeenCalled();
  });
});

describe("RealtimePublisher.closePluginChannel", () => {
  it("tells every subscriber and then empties the instance", () => {
    const calls: unknown[] = [];
    const publisher = new RealtimePublisher();
    publisher.bind({
      to: (name: string) => ({
        emit: (...args: unknown[]) => calls.push(["emit", name, ...args]),
      }),
      in: (name: string) => ({
        socketsLeave: (room: string) => calls.push(["leave", name, room]),
      }),
    } as unknown as Server);

    publisher.closePluginChannel(session);

    expect(calls).toEqual([
      ["emit", sessionName, ...ended(session, "closed")],
      ["leave", sessionName, sessionName],
    ]);
  });
});

describe("RealtimePublisher.evictPluginChannels", () => {
  it("ends the plugin's channels on this process only", async () => {
    const cards = { pluginId: "poker-plugin", channel: "cards", roomId: "g1", key: null };
    const cardsName = "plugin:poker-plugin:cards:g1:";
    const foreign = "plugin:board-plugin:cards:g1:";
    const socket = fakeSocket(
      "user:u1",
      "plugin-index:poker-plugin",
      sessionName,
      cardsName,
      foreign,
    );
    const fetchSockets = jest.fn().mockResolvedValue([socket]);
    const inRoom = jest.fn().mockReturnValue({ fetchSockets });
    const publisher = new RealtimePublisher();
    // No cluster-wide `in`, so evicting through it would throw.
    publisher.bind({ local: { in: inRoom } } as unknown as Server);

    await publisher.evictPluginChannels("poker-plugin");

    expect(inRoom.mock.calls).toEqual([["plugin-index:poker-plugin"]]);
    expect(socket.emit.mock.calls).toEqual([
      ended(session, "unavailable"),
      ended(cards, "unavailable"),
    ]);
    expect([...socket.rooms]).toEqual(["user:u1", foreign]);
  });
});

describe("RealtimePublisher.removeUserFromRoom", () => {
  const bind = (fetchSockets: jest.Mock) => {
    const socketsLeave = jest.fn();
    const inRoom = jest.fn().mockReturnValue({ socketsLeave, fetchSockets });
    const publisher = new RealtimePublisher();
    publisher.bind({ in: inRoom } as unknown as Server);
    return { publisher, inRoom, socketsLeave };
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));

  it("removes every connection of that user from the room channel", () => {
    const { publisher, inRoom, socketsLeave } = bind(jest.fn().mockResolvedValue([]));

    publisher.removeUserFromRoom("u1", "g1");

    expect(inRoom).toHaveBeenCalledWith("user:u1");
    expect(socketsLeave).toHaveBeenCalledWith("room:g1");
  });

  it("revokes only the room-scoped channels of that room", async () => {
    const cards = "plugin:poll-plugin:cards:g1:";
    const otherRoom = "plugin:poll-plugin:cards:g2:";
    const unscoped = "plugin:poker-plugin:session::s1";
    const socket = fakeSocket("user:u1", cards, sessionName, otherRoom, unscoped);
    const { publisher } = bind(jest.fn().mockResolvedValue([socket]));

    publisher.removeUserFromRoom("u1", "g1");
    await settle();

    expect(socket.emit.mock.calls).toEqual([
      ended({ pluginId: "poll-plugin", channel: "cards", roomId: "g1", key: null }, "revoked"),
      ended(session, "revoked"),
    ]);
    expect([...socket.rooms]).toEqual(["user:u1", otherRoom, unscoped]);
  });

  it("logs a failed revocation instead of throwing", async () => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const { publisher } = bind(jest.fn().mockRejectedValue(new Error("redis timeout")));

    publisher.removeUserFromRoom("u1", "g1");
    await settle();

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("redis timeout"));
    warn.mockRestore();
  });
});

describe("RealtimePublisher before a server is bound", () => {
  it("does nothing", async () => {
    const publisher = new RealtimePublisher();

    expect(() => {
      publisher.removeUserFromRoom("u1", "g1");
      publisher.closePluginChannel(session);
    }).not.toThrow();
    await expect(publisher.kickFromPluginChannel(session, "u1")).resolves.toBeUndefined();
    await expect(publisher.evictPluginChannels("poker-plugin")).resolves.toBeUndefined();
  });
});

describe("RealtimePublisher.emitCallUpdated", () => {
  const participant = (id: string, state: "JOINED" | "RINGING") => ({
    user: { id, email: `${id}@example.com`, name: null, avatarUpdatedAt: null },
    state,
    joinedAt: null,
    leftAt: null,
  });
  const call: CallView = {
    id: "c1",
    roomId: "r1",
    roomKind: "GROUP",
    status: "RINGING",
    outcome: null,
    callerId: "ada",
    ringExpiresAt: "2026-01-02T00:00:30.000Z",
    answeredAt: null,
    endedAt: null,
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    participants: [participant("ada", "JOINED"), participant("bora", "RINGING")],
  };

  it("emits one event to each recipient's personal channel and nowhere else", () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new RealtimePublisher();
    publisher.bind({ to } as unknown as Server);

    publisher.emitCallUpdated(call, ["ada", "deniz"]);

    expect(to.mock.calls).toEqual([["user:ada"], ["user:deniz"]]);
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenCalledWith("event", { type: "call.updated", call });
  });
});
