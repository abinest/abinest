import { type CallView, type PluginEmbedUpdatedEvent, type PluginEvent } from "@abinest/contracts";
import { type Server } from "socket.io";

import { RealtimePublisher } from "../../src/realtime/realtime.publisher";

describe("RealtimePublisher.emitPluginEmbedUpdated", () => {
  const event: PluginEmbedUpdatedEvent = {
    type: "plugin.embed.updated",
    roomId: "r1",
    embedId: "cm3x",
    pluginId: "poll-plugin",
    kind: "poll",
    data: { revision: 1 },
  };

  it("emits only to the room channel", () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new RealtimePublisher();
    publisher.bind({ to } as unknown as Server);

    publisher.emitPluginEmbedUpdated(event);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith("room:r1");
    expect(emit).toHaveBeenCalledWith("event", event);
  });

  it("does nothing before a server is bound", () => {
    expect(() => new RealtimePublisher().emitPluginEmbedUpdated(event)).not.toThrow();
  });
});

describe("RealtimePublisher.emitPluginEvent", () => {
  const event: PluginEvent = {
    type: "plugin.event",
    roomId: "r5",
    pluginId: "board-plugin",
    event: "card.moved",
    data: { cardId: "c1" },
  };

  it("emits only to the room channel", () => {
    const emit = jest.fn();
    const to = jest.fn().mockReturnValue({ emit });
    const publisher = new RealtimePublisher();
    publisher.bind({ to } as unknown as Server);

    publisher.emitPluginEvent(event);

    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenCalledWith("room:r5");
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith("event", event);
  });

  it("does nothing before a server is bound", () => {
    expect(() => new RealtimePublisher().emitPluginEvent(event)).not.toThrow();
  });
});

describe("RealtimePublisher.removeUserFromRoom", () => {
  it("removes every connection of that user from the room channel", () => {
    const socketsLeave = jest.fn();
    const inRoom = jest.fn().mockReturnValue({ socketsLeave });
    const publisher = new RealtimePublisher();
    publisher.bind({ in: inRoom } as unknown as Server);

    publisher.removeUserFromRoom("u1", "r1");

    expect(inRoom).toHaveBeenCalledWith("user:u1");
    expect(socketsLeave).toHaveBeenCalledWith("room:r1");
  });

  it("does nothing before a server is bound", () => {
    expect(() => new RealtimePublisher().removeUserFromRoom("u1", "r1")).not.toThrow();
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
