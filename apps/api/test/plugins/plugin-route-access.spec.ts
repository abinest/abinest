import { ErrorCode, type AuthUser } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PluginRouteAccess } from "../../src/plugins/plugin-route-access";
import { type RegisteredPluginRoute } from "../../src/plugins/plugin-route-registry";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { loadReadableRoom, loadVisibleRoom } from "../../src/rooms/room-access";

jest.mock("../../src/rooms/room-access", () => ({
  ...jest.requireActual<object>("../../src/rooms/room-access"),
  loadVisibleRoom: jest.fn(),
  loadReadableRoom: jest.fn(),
}));

describe("PluginRouteAccess", () => {
  const prisma = {
    room: { findUnique: jest.fn() },
    roomParticipant: { findUnique: jest.fn() },
    membership: { findUnique: jest.fn() },
    pluginInstall: { findUnique: jest.fn() },
  };
  const embeds = { getForPlugin: jest.fn() };
  const access = new PluginRouteAccess(
    prisma as unknown as PrismaService,
    embeds as unknown as PluginEmbedsService,
  );
  const loadRoom = jest.mocked(loadVisibleRoom);
  const readRoom = jest.mocked(loadReadableRoom);
  const user: AuthUser = { userId: "u1", email: "a@example.com", role: "USER" };

  function route(overrides: Partial<RegisteredPluginRoute>): RegisteredPluginRoute {
    return {
      pluginId: "hello",
      method: "POST",
      path: "/x",
      auth: "session",
      handle: () => ({}),
      ...overrides,
    };
  }

  const post = (body: unknown) => ({ method: "POST", query: {}, body });
  const chatRoom = { id: "r1", kind: "CHAT", archivedAt: null, workspace: { projectId: "p1" } };
  const get = (query: unknown) => ({ method: "GET", query, body: undefined });

  beforeEach(() => {
    jest.clearAllMocks();
    loadRoom.mockResolvedValue(chatRoom as never);
    readRoom.mockResolvedValue(chatRoom as never);
  });

  it("returns nulls for an unscoped route without touching the database", async () => {
    await expect(access.resolve(route({}), user, post({}))).resolves.toEqual({
      room: null,
      embed: null,
    });
    expect(loadRoom).not.toHaveBeenCalled();
  });

  describe("room scope", () => {
    const scoped = route({ scope: "room", roomKinds: ["CHAT", "GROUP"] });

    it("returns the room and a null embed for an allowed room", async () => {
      await expect(access.resolve(scoped, user, post({ roomId: "r1" }))).resolves.toEqual({
        room: { id: "r1", kind: "CHAT", archived: false, projectId: "p1", plugin: null },
        embed: null,
      });
      expect(loadRoom).toHaveBeenCalledWith(prisma, "u1", "r1");
    });

    it("returns a null project for a group room", async () => {
      loadRoom.mockResolvedValue({
        id: "g1",
        kind: "GROUP",
        archivedAt: null,
        workspace: null,
      } as never);

      await expect(access.resolve(scoped, user, post({ roomId: "g1" }))).resolves.toMatchObject({
        room: { id: "g1", kind: "GROUP", projectId: null },
      });
    });

    it("rejects a missing, empty or non-string roomId before loading the room", async () => {
      for (const body of [{}, { roomId: "" }, { roomId: 7 }, undefined]) {
        await expect(access.resolve(scoped, user, post(body))).rejects.toMatchObject({
          code: ErrorCode.VALIDATION_FAILED,
        });
      }
      expect(loadRoom).not.toHaveBeenCalled();
    });

    it("surfaces a hidden room as ROOM_NOT_FOUND", async () => {
      loadRoom.mockRejectedValue(new AppException(ErrorCode.ROOM_NOT_FOUND));
      await expect(access.resolve(scoped, user, post({ roomId: "r9" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });

    it("rejects a room kind outside roomKinds", async () => {
      loadRoom.mockResolvedValue({ id: "r3", kind: "PRIVATE", archivedAt: null } as never);
      await expect(access.resolve(scoped, user, post({ roomId: "r3" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_KIND_INVALID,
      });
    });

    it("rejects a write in an archived room but allows a GET", async () => {
      loadRoom.mockResolvedValue({ ...chatRoom, archivedAt: new Date() } as never);
      await expect(access.resolve(scoped, user, post({ roomId: "r1" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_ARCHIVED,
      });
      await expect(
        access.resolve({ ...scoped, method: "GET" }, user, get({ roomId: "r1" })),
      ).resolves.toMatchObject({ room: { id: "r1", archived: true } });
    });

    it("reads roomId from the query for GET and DELETE", async () => {
      await access.resolve({ ...scoped, method: "DELETE" }, user, {
        method: "DELETE",
        query: { roomId: "r1" },
        body: undefined,
      });
      expect(loadRoom).toHaveBeenCalledWith(prisma, "u1", "r1");
    });
  });

  describe("plugin rooms", () => {
    const scoped = route({ scope: "room", roomKinds: ["PLUGIN"] });
    const board = {
      id: "r5",
      kind: "PLUGIN",
      archivedAt: null,
      pluginId: "board-plugin",
      pluginRoomType: "board",
      workspace: { projectId: "p1" },
    };

    it.each(["board-plugin", "hello"])(
      "passes the room's plugin identity to a %s route",
      async (pluginId) => {
        loadRoom.mockResolvedValue(board as never);

        await expect(
          access.resolve({ ...scoped, pluginId }, user, post({ roomId: "r5" })),
        ).resolves.toEqual({
          room: {
            id: "r5",
            kind: "PLUGIN",
            archived: false,
            projectId: "p1",
            plugin: { id: "board-plugin", type: "board" },
          },
          embed: null,
        });
      },
    );

    it("hides a room of a disabled plugin", async () => {
      loadRoom.mockImplementation(
        jest.requireActual<{ loadVisibleRoom: typeof loadVisibleRoom }>(
          "../../src/rooms/room-access",
        ).loadVisibleRoom,
      );
      prisma.room.findUnique.mockResolvedValue(board);
      prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER" });
      prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: false });

      await expect(access.resolve(scoped, user, post({ roomId: "r5" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });
  });

  describe("embed scope", () => {
    const scoped = route({ scope: "embed" });
    const embed = { id: "e1", kind: "poll", ref: "p1", roomId: "r1" };

    beforeEach(() => {
      embeds.getForPlugin.mockResolvedValue(embed);
    });

    it("returns the room with its project and the embed of the plugin's own embed", async () => {
      await expect(access.resolve(scoped, user, post({ embedId: "e1" }))).resolves.toEqual({
        room: { id: "r1", kind: "CHAT", archived: false, projectId: "p1", plugin: null },
        embed: { id: "e1", kind: "poll", ref: "p1" },
      });
      expect(embeds.getForPlugin).toHaveBeenCalledWith("hello", "e1");
      expect(readRoom).toHaveBeenCalledWith(prisma, "u1", "r1");
    });

    it("rejects a missing embedId with 422", async () => {
      await expect(access.resolve(scoped, user, post({}))).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
      expect(embeds.getForPlugin).not.toHaveBeenCalled();
    });

    it("passes through EMBED_NOT_FOUND for an unknown or foreign embed", async () => {
      embeds.getForPlugin.mockRejectedValue(new AppException(ErrorCode.EMBED_NOT_FOUND));
      await expect(access.resolve(scoped, user, post({ embedId: "nope" }))).rejects.toMatchObject({
        code: ErrorCode.EMBED_NOT_FOUND,
      });
      expect(readRoom).not.toHaveBeenCalled();
    });

    it("hides an embed whose room the caller cannot see", async () => {
      readRoom.mockRejectedValue(new AppException(ErrorCode.ROOM_NOT_FOUND));
      await expect(access.resolve(scoped, user, post({ embedId: "e1" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });

    it("rejects a write when the embed's room is archived", async () => {
      readRoom.mockResolvedValue({ ...chatRoom, archivedAt: new Date() } as never);
      await expect(access.resolve(scoped, user, post({ embedId: "e1" }))).rejects.toMatchObject({
        code: ErrorCode.ROOM_ARCHIVED,
      });
    });
  });
});
