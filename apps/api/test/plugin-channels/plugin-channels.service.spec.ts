import { ErrorCode, PLUGIN_EVENT_DATA_MAX_BYTES } from "@abinest/contracts";
import { type PluginChannelDefinition } from "@abinest/plugin-sdk-server";
import { Logger } from "@nestjs/common";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginChannelsService } from "../../src/plugin-channels/plugin-channels.service";
import { PluginChannelRegistry } from "../../src/plugins/plugin-channel-registry";
import { PluginChannelAccess } from "../../src/realtime/plugin-channel-access";
import { loadVisibleRoom } from "../../src/rooms/room-access";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
jest.mock("../../src/rooms/room-access", () => ({ loadVisibleRoom: jest.fn() }));

const visibility = jest.mocked(loadVisibleRoom);

const sessions = { authenticate: jest.fn() };
const realtime = {
  emitPluginChannelEvent: jest.fn(),
  kickFromPluginChannel: jest.fn(),
  closePluginChannel: jest.fn(),
  evictPluginChannels: jest.fn(),
};

const authorize = jest.fn();
const user = { userId: "u1", email: "ada@example.com", role: "USER" };
const room = {
  id: "r1",
  kind: "CHAT",
  pluginId: null,
  pluginRoomType: null,
  archivedAt: null,
  workspace: { projectId: "p1" },
};

let registry: PluginChannelRegistry;
let access: PluginChannelAccess;
let service: PluginChannelsService;

const register = (channel: PluginChannelDefinition, pluginId = "poker-plugin") => {
  registry.register(pluginId, channel);
};
const cards: PluginChannelDefinition = { name: "cards", scope: "room" };
const session: PluginChannelDefinition = { name: "session", authorize };

const toSession = { pluginId: "poker-plugin", channel: "session", key: "s1" };
const toCards = { pluginId: "poker-plugin", channel: "cards", roomId: "r1" };
const granted = { ok: true };
const denied = { ok: false, reason: "denied" };
const unavailable = { ok: false, reason: "unavailable" };

const showRoom = (changes: object = {}) => {
  visibility.mockResolvedValue({ ...room, ...changes } as never);
};

beforeEach(() => {
  jest.resetAllMocks();
  registry = new PluginChannelRegistry();
  access = new PluginChannelAccess();
  service = new PluginChannelsService(
    sessions as never,
    {} as never,
    registry,
    realtime as never,
    access,
  );
  sessions.authenticate.mockResolvedValue({
    ...user,
    sessionId: "sess",
    passwordExpired: false,
    emailVerificationPending: false,
  });
  authorize.mockReturnValue(true);
  showRoom();
});

describe("PluginChannelsService subscribe", () => {
  it("answers the realtime port once the module has started", async () => {
    register(cards);
    await expect(access.decide("raw", toCards)).resolves.toEqual(unavailable);

    service.onModuleInit();

    await expect(access.decide("raw", toCards)).resolves.toEqual(granted);
    expect(sessions.authenticate).toHaveBeenCalledWith("raw", { slideIdle: false });
  });

  it("denies an invalid session before looking at any channel", async () => {
    sessions.authenticate.mockRejectedValue(
      new AppException(ErrorCode.UNAUTHORIZED, { detail: "Session revoked." }),
    );

    await expect(service.decide("raw", toCards)).resolves.toEqual(denied);
  });

  it.each(["passwordExpired", "emailVerificationPending"])("denies %s", async (flag) => {
    register(cards);
    sessions.authenticate.mockResolvedValue({ ...user, [flag]: true });

    await expect(service.decide("raw", toCards)).resolves.toEqual(denied);
  });

  it("does not turn a failing session lookup into a refusal", async () => {
    sessions.authenticate.mockRejectedValue(new Error("db down"));

    await expect(service.decide("raw", toCards)).rejects.toThrow("db down");
  });

  it("is unavailable when the plugin is not running, without asking it", async () => {
    register(session);
    registry.clear("poker-plugin");

    await expect(service.decide("raw", toSession)).resolves.toEqual(unavailable);
    expect(authorize).not.toHaveBeenCalled();
  });

  it("is unavailable for a channel the plugin never registered", async () => {
    register(cards);

    await expect(service.decide("raw", { ...toCards, channel: "nope" })).resolves.toEqual(
      unavailable,
    );
  });

  it("does not reach another plugin's channel of the same name", async () => {
    register(cards, "poll-plugin");

    await expect(service.decide("raw", toCards)).resolves.toEqual(unavailable);
  });

  it.each([
    ["a room-scoped channel without a room id", { ...toCards, roomId: undefined, key: "s1" }],
    ["an unscoped channel with a room id", { ...toSession, roomId: "r1" }],
    ["an unscoped channel without a key", { ...toSession, key: undefined }],
  ])("denies %s", async (_name, input) => {
    register(cards);
    register(session);

    await expect(service.decide("raw", input)).resolves.toEqual(denied);
    expect(authorize).not.toHaveBeenCalled();
  });
});

describe("PluginChannelsService room-scoped subscribe", () => {
  it("grants a visible room to a channel without authorize", async () => {
    register(cards);

    await expect(service.decide("raw", toCards)).resolves.toEqual(granted);
    expect(visibility).toHaveBeenCalledWith({}, "u1", "r1");
  });

  it("denies a room the user cannot see, without asking the plugin", async () => {
    register({ ...cards, authorize });
    visibility.mockRejectedValue(
      new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." }),
    );

    await expect(service.decide("raw", toCards)).resolves.toEqual(denied);
    expect(authorize).not.toHaveBeenCalled();
  });

  it("denies a room kind outside roomKinds", async () => {
    register({ ...cards, roomKinds: ["PLUGIN"], authorize });

    await expect(service.decide("raw", toCards)).resolves.toEqual(denied);
    expect(authorize).not.toHaveBeenCalled();
  });

  it("denies another plugin's room", async () => {
    register({ ...cards, roomKinds: ["PLUGIN"], authorize });
    showRoom({ kind: "PLUGIN", pluginId: "board-plugin", pluginRoomType: "board" });

    await expect(service.decide("raw", toCards)).resolves.toEqual(denied);
    expect(authorize).not.toHaveBeenCalled();
  });

  it("gives authorize the user, the key and the room as routes see it", async () => {
    register({ ...cards, authorize });
    showRoom({ kind: "PLUGIN", pluginId: "poker-plugin", pluginRoomType: "table" });

    await expect(service.decide("raw", { ...toCards, key: "s1" })).resolves.toEqual(granted);
    expect(authorize).toHaveBeenCalledWith({
      user,
      key: "s1",
      room: {
        id: "r1",
        kind: "PLUGIN",
        archived: false,
        projectId: "p1",
        plugin: { id: "poker-plugin", type: "table" },
      },
    });
  });
});

describe("PluginChannelsService authorize", () => {
  beforeEach(() => {
    register(session);
  });

  it("grants on true, with no room for an unscoped channel", async () => {
    authorize.mockResolvedValue(true);

    await expect(service.decide("raw", toSession)).resolves.toEqual(granted);
    expect(authorize).toHaveBeenCalledWith({ user, room: null, key: "s1" });
    expect(visibility).not.toHaveBeenCalled();
  });

  it.each([false, "yes", 1, undefined, {}])("denies the result %j", async (result) => {
    authorize.mockResolvedValue(result);

    await expect(service.decide("raw", toSession)).resolves.toEqual(denied);
  });

  it.each([
    ["throws", new Error("boom")],
    ["does not answer in time", new AppException(ErrorCode.PLUGIN_TIMEOUT, {})],
  ])("denies and logs when it %s", async (_name, error) => {
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    authorize.mockRejectedValue(error);

    await expect(service.decide("raw", toSession)).resolves.toEqual(denied);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("[plugin:poker-plugin]"));
    warn.mockRestore();
  });

  it("is unavailable when the plugin stops while it decides", async () => {
    authorize.mockImplementation(() => {
      registry.clear("poker-plugin");
      return true;
    });

    await expect(service.decide("raw", toSession)).resolves.toEqual(unavailable);
  });
});

describe("PluginChannelsService publish", () => {
  const event = { event: "card.moved", data: { id: "c1" } };

  beforeEach(() => {
    register(cards);
    register(session);
  });

  it("emits to the addressed instance with a null key", async () => {
    await service.publish("poker-plugin", { channel: "cards", roomId: "r1", ...event });

    expect(realtime.emitPluginChannelEvent.mock.calls).toEqual([
      [
        {
          type: "plugin.channel.event",
          pluginId: "poker-plugin",
          channel: "cards",
          roomId: "r1",
          key: null,
          ...event,
        },
      ],
    ]);
  });

  it("addresses each key separately", async () => {
    await service.publish("poker-plugin", { channel: "cards", roomId: "r1", key: "s2", ...event });

    expect(realtime.emitPluginChannelEvent).toHaveBeenCalledWith(
      expect.objectContaining({ roomId: "r1", key: "s2" }),
    );
  });

  it("keeps nothing for a later subscriber", async () => {
    await service.publish("poker-plugin", { channel: "session", key: "s1", ...event });
    realtime.emitPluginChannelEvent.mockClear();

    await service.decide("raw", toSession);

    expect(realtime.emitPluginChannelEvent).not.toHaveBeenCalled();
  });

  it.each([
    ["an unregistered channel", { channel: "other", key: "s1" }],
    ["a room id on an unscoped channel", { channel: "session", roomId: "r1", key: "s1" }],
    ["a missing room id on a room-scoped channel", { channel: "cards", key: "s1" }],
    ["a key with a colon", { channel: "session", key: "a:b" }],
    ["an invalid event name", { channel: "session", key: "s1", event: "Card:Moved" }],
    [
      "data over the byte limit",
      { channel: "session", key: "s1", data: { v: "x".repeat(PLUGIN_EVENT_DATA_MAX_BYTES) } },
    ],
    ["array data", { channel: "session", key: "s1", data: [1] }],
  ])("rejects %s and delivers nothing", async (_name, changes) => {
    await expect(
      service.publish("poker-plugin", { ...event, ...changes } as never),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(realtime.emitPluginChannelEvent).not.toHaveBeenCalled();
  });

  it("never publishes under a plugin id the plugin puts in its input", async () => {
    await service.publish("poker-plugin", {
      channel: "session",
      key: "s1",
      pluginId: "vote-plugin",
      ...event,
    } as never);

    expect(realtime.emitPluginChannelEvent).toHaveBeenCalledWith(
      expect.objectContaining({ pluginId: "poker-plugin" }),
    );
  });
});

describe("PluginChannelsService kick, close and evict", () => {
  const address = { pluginId: "poker-plugin", channel: "session", roomId: null, key: "s1" };

  beforeEach(() => {
    register(session);
  });

  it("kicks one user from the instance", async () => {
    await service.kick("poker-plugin", { channel: "session", key: "s1", userId: "u2" });

    expect(realtime.kickFromPluginChannel.mock.calls).toEqual([[address, "u2"]]);
  });

  it("checks a kicked user again on the next subscription", async () => {
    await service.kick("poker-plugin", { channel: "session", key: "s1", userId: "u1" });
    authorize.mockResolvedValue(false);

    await expect(service.decide("raw", toSession)).resolves.toEqual(denied);
  });

  it("closes the instance without blocking later subscriptions", async () => {
    await service.close("poker-plugin", { channel: "session", key: "s1" });

    expect(realtime.closePluginChannel.mock.calls).toEqual([[address]]);
    await expect(service.decide("raw", toSession)).resolves.toEqual(granted);
  });

  it.each([
    ["an unregistered channel", { channel: "other", key: "s1", userId: "u1" }],
    ["an invalid target", { channel: "session", roomId: "r1", key: "s1", userId: "u1" }],
  ])("rejects a kick and a close for %s", async (_name, input) => {
    await expect(service.kick("poker-plugin", input)).rejects.toThrow("invalid target");
    await expect(service.close("poker-plugin", input)).rejects.toThrow("invalid target");
    expect(realtime.kickFromPluginChannel).not.toHaveBeenCalled();
    expect(realtime.closePluginChannel).not.toHaveBeenCalled();
  });

  it("rejects a kick without a user", async () => {
    await expect(
      service.kick("poker-plugin", { channel: "session", key: "s1" } as never),
    ).rejects.toThrow("userId is required");
    expect(realtime.kickFromPluginChannel).not.toHaveBeenCalled();
  });

  it("evicts a stopped plugin's sockets", async () => {
    await service.evict("poker-plugin");

    expect(realtime.evictPluginChannels).toHaveBeenCalledWith("poker-plugin");
  });
});
