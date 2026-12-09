import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginEmbedsService, pluginEmbedIds } from "../../src/plugin-embeds/plugin-embeds.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

function codeOf(error: unknown): string | undefined {
  return error instanceof AppException ? error.code : undefined;
}

const realtime = { emitPluginEmbedUpdated: jest.fn() };

describe("PluginEmbedsService.create", () => {
  const prisma = {
    room: { findUnique: jest.fn() },
    pluginEmbed: { create: jest.fn() },
  };
  const service = new PluginEmbedsService(prisma as unknown as PrismaService, realtime as never);
  const input = { roomId: "r1", kind: "poll", ref: "p_81" };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.room.findUnique.mockResolvedValue({ kind: "CHAT", archivedAt: null });
    prisma.pluginEmbed.create.mockResolvedValue({ id: "cm3x" });
  });

  it("stores an embed for a chat room under the calling plugin", async () => {
    await expect(service.create("poll-plugin", input)).resolves.toEqual({ id: "cm3x" });
    expect(prisma.pluginEmbed.create).toHaveBeenCalledWith({
      data: { pluginId: "poll-plugin", kind: "poll", ref: "p_81", roomId: "r1" },
      select: { id: true },
    });
  });

  it("accepts a group room", async () => {
    prisma.room.findUnique.mockResolvedValue({ kind: "GROUP", archivedAt: null });
    await expect(service.create("poll-plugin", input)).resolves.toEqual({ id: "cm3x" });
  });

  it.each(["PRIVATE", "ANNOUNCEMENT", "PLUGIN"])("rejects a %s room", async (kind) => {
    prisma.room.findUnique.mockResolvedValue({ kind, archivedAt: null });
    const error = await service.create("poll-plugin", input).catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.ROOM_KIND_INVALID);
    expect(prisma.pluginEmbed.create).not.toHaveBeenCalled();
  });

  it("rejects an archived room", async () => {
    prisma.room.findUnique.mockResolvedValue({ kind: "CHAT", archivedAt: new Date() });
    const error = await service.create("poll-plugin", input).catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.ROOM_ARCHIVED);
    expect(prisma.pluginEmbed.create).not.toHaveBeenCalled();
  });

  it("rejects an unknown room", async () => {
    prisma.room.findUnique.mockResolvedValue(null);
    const error = await service.create("poll-plugin", input).catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.ROOM_NOT_FOUND);
  });

  it.each([
    { kind: "Poll", ref: "p_81" },
    { kind: "poll", ref: "a b" },
    { kind: "poll", ref: "" },
    { kind: "", ref: "p_81" },
    { kind: "poll", ref: "x".repeat(129) },
  ])("rejects a bad kind or ref %j before touching the database", async (bad) => {
    const error = await service
      .create("poll-plugin", { roomId: "r1", ...bad })
      .catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
    expect(prisma.room.findUnique).not.toHaveBeenCalled();
    expect(prisma.pluginEmbed.create).not.toHaveBeenCalled();
  });

  it("rejects a duplicate kind and ref for the same plugin", async () => {
    prisma.pluginEmbed.create.mockRejectedValue({ code: "P2002" });
    const error = await service.create("poll-plugin", input).catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.CONFLICT);
  });

  it("lets another plugin reuse the same kind and ref", async () => {
    prisma.pluginEmbed.create.mockResolvedValue({ id: "cm4y" });
    await expect(service.create("vote-plugin", input)).resolves.toEqual({ id: "cm4y" });
    expect(prisma.pluginEmbed.create).toHaveBeenCalledWith({
      data: { pluginId: "vote-plugin", kind: "poll", ref: "p_81", roomId: "r1" },
      select: { id: true },
    });
  });

  it("rethrows unexpected database errors", async () => {
    const boom = new Error("db down");
    prisma.pluginEmbed.create.mockRejectedValue(boom);
    await expect(service.create("poll-plugin", input)).rejects.toBe(boom);
  });
});

describe("PluginEmbedsService token helpers", () => {
  const prisma = { pluginEmbed: { findMany: jest.fn() } };
  const db = prisma as unknown as PrismaService;
  const service = new PluginEmbedsService(db, realtime as never);
  const poll = { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81", roomId: "r1" };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe("pluginEmbedIds", () => {
    it("returns distinct ids outside code in order of first appearance", () => {
      const body = "<plugin:b> a <plugin:a> <plugin:b> `<plugin:c>` \\<plugin:d>";
      expect(pluginEmbedIds(body)).toEqual(["b", "a"]);
    });

    it("ignores other token kinds", () => {
      expect(pluginEmbedIds("<mention:u1> <command:hello>")).toEqual([]);
    });
  });

  describe("assertBodyEmbeds", () => {
    it("accepts tokens that belong to the room with one query", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "r1" }]);
      await expect(
        service.assertBodyEmbeds(db, "r1", "Lunch? <plugin:cm3x> <plugin:cm3x>"),
      ).resolves.toBeUndefined();
      expect(prisma.pluginEmbed.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.pluginEmbed.findMany).toHaveBeenCalledWith({
        where: { id: { in: ["cm3x"] } },
        select: { id: true, roomId: true },
      });
    });

    it("rejects a token from another room", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "r1" }]);
      const error = await service
        .assertBodyEmbeds(db, "r2", "<plugin:cm3x>")
        .catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ErrorCode.EMBED_INVALID);
    });

    it("rejects an unknown id even when another token is valid", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "r1" }]);
      const error = await service
        .assertBodyEmbeds(db, "r1", "<plugin:cm3x> <plugin:nope>")
        .catch((e: unknown) => e);
      expect(codeOf(error)).toBe(ErrorCode.EMBED_INVALID);
    });

    it("skips the query for code-only, escaped or token-free bodies", async () => {
      for (const body of ["hello", "`<plugin:nope>`", "\\<plugin:nope>", "<mention:u1>"]) {
        await service.assertBodyEmbeds(db, "r1", body);
      }
      expect(prisma.pluginEmbed.findMany).not.toHaveBeenCalled();
    });
  });

  describe("loadForMessages", () => {
    it("loads a whole page with one query and keeps first-appearance order", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([
        poll,
        { id: "cm4y", pluginId: "poll-plugin", kind: "poll", ref: "p_82", roomId: "r1" },
      ]);
      const result = await service.loadForMessages([
        { id: "m1", roomId: "r1", body: "<plugin:cm4y> and <plugin:cm3x> <plugin:cm4y>" },
        { id: "m2", roomId: "r1", body: "plain" },
        { id: "m3", roomId: "r1", body: "<plugin:cm3x>" },
      ]);
      expect(prisma.pluginEmbed.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.pluginEmbed.findMany).toHaveBeenCalledWith({
        where: { id: { in: ["cm4y", "cm3x"] } },
        select: { id: true, pluginId: true, kind: true, ref: true, roomId: true },
      });
      expect(result.get("m1")?.map((e) => e.id)).toEqual(["cm4y", "cm3x"]);
      expect(result.get("m1")?.[1]).toEqual({
        id: "cm3x",
        pluginId: "poll-plugin",
        kind: "poll",
        ref: "p_81",
      });
      expect(result.get("m2")).toEqual([]);
      expect(result.get("m3")?.map((e) => e.id)).toEqual(["cm3x"]);
    });

    it("drops a card that belongs to another room than the message", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([poll]);
      const result = await service.loadForMessages([
        { id: "m1", roomId: "r2", body: "<plugin:cm3x>" },
        { id: "m2", roomId: "r1", body: "<plugin:cm3x>" },
      ]);
      expect(result.get("m1")).toEqual([]);
      expect(result.get("m2")?.map((e) => e.id)).toEqual(["cm3x"]);
    });

    it("drops ids with no row", async () => {
      prisma.pluginEmbed.findMany.mockResolvedValue([]);
      const result = await service.loadForMessages([
        { id: "m1", roomId: "r1", body: "<plugin:nope>" },
      ]);
      expect(result.get("m1")).toEqual([]);
    });

    it("issues no query when no message holds a plugin token", async () => {
      const result = await service.loadForMessages([
        { id: "m1", roomId: "r1", body: "hi" },
        { id: "m2", roomId: "r1", body: "`<plugin:x>`" },
      ]);
      expect(prisma.pluginEmbed.findMany).not.toHaveBeenCalled();
      expect([...result.entries()]).toEqual([
        ["m1", []],
        ["m2", []],
      ]);
    });
  });
});

describe("PluginEmbedsService.publish", () => {
  const prisma = { pluginEmbed: { findUnique: jest.fn() } };
  const service = new PluginEmbedsService(prisma as unknown as PrismaService, realtime as never);
  const data = { revision: 3, voterCount: 3 };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.pluginEmbed.findUnique.mockResolvedValue({ id: "cm3x", roomId: "r1" });
  });

  it("emits the data to the embed's room and stores nothing", async () => {
    await service.publish("poll-plugin", "poll", "p_81", data);

    expect(prisma.pluginEmbed.findUnique).toHaveBeenCalledWith({
      where: { pluginId_kind_ref: { pluginId: "poll-plugin", kind: "poll", ref: "p_81" } },
      select: { id: true, roomId: true },
    });
    expect(realtime.emitPluginEmbedUpdated).toHaveBeenCalledTimes(1);
    expect(realtime.emitPluginEmbedUpdated).toHaveBeenCalledWith({
      type: "plugin.embed.updated",
      roomId: "r1",
      embedId: "cm3x",
      pluginId: "poll-plugin",
      kind: "poll",
      data,
    });
  });

  it("rejects a kind and ref the plugin never created", async () => {
    prisma.pluginEmbed.findUnique.mockResolvedValue(null);
    const error = await service
      .publish("poll-plugin", "poll", "nope", data)
      .catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.EMBED_NOT_FOUND);
    expect(realtime.emitPluginEmbedUpdated).not.toHaveBeenCalled();
  });

  it("only finds embeds under the calling plugin id", async () => {
    await service.publish("vote-plugin", "poll", "p_81", data);
    expect(prisma.pluginEmbed.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { pluginId_kind_ref: { pluginId: "vote-plugin", kind: "poll", ref: "p_81" } },
      }),
    );
  });

  it.each([
    ["oversized", { a: "x".repeat(5000) }],
    ["array", [1, 2]],
    ["null", null],
    ["non-JSON", { at: new Date() }],
  ])("rejects %s data before any lookup", async (_name, bad) => {
    const error = await service
      .publish("poll-plugin", "poll", "p_81", bad)
      .catch((e: unknown) => e);
    expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
    expect(prisma.pluginEmbed.findUnique).not.toHaveBeenCalled();
    expect(realtime.emitPluginEmbedUpdated).not.toHaveBeenCalled();
  });

  it("does not touch message events", async () => {
    const other = { emitMessageUpdated: jest.fn(), emitToUser: jest.fn() };
    const isolated = new PluginEmbedsService(
      prisma as unknown as PrismaService,
      { ...realtime, ...other } as never,
    );
    await isolated.publish("poll-plugin", "poll", "p_81", data);
    expect(other.emitMessageUpdated).not.toHaveBeenCalled();
    expect(other.emitToUser).not.toHaveBeenCalled();
  });
});

describe("PluginEmbedsService.getForPlugin", () => {
  const prisma = { pluginEmbed: { findUnique: jest.fn() } };
  const service = new PluginEmbedsService(prisma as unknown as PrismaService, realtime as never);
  const row = { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p1", roomId: "r1" };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("returns the plugin's own embed", async () => {
    prisma.pluginEmbed.findUnique.mockResolvedValue(row);
    await expect(service.getForPlugin("poll-plugin", "cm3x")).resolves.toEqual({
      id: "cm3x",
      kind: "poll",
      ref: "p1",
      roomId: "r1",
    });
    expect(prisma.pluginEmbed.findUnique).toHaveBeenCalledWith({ where: { id: "cm3x" } });
  });

  it("reports an unknown embed and another plugin's embed as EMBED_NOT_FOUND", async () => {
    prisma.pluginEmbed.findUnique.mockResolvedValueOnce(null);
    await expect(service.getForPlugin("poll-plugin", "nope")).rejects.toMatchObject({
      code: ErrorCode.EMBED_NOT_FOUND,
    });
    prisma.pluginEmbed.findUnique.mockResolvedValueOnce({ ...row, pluginId: "other" });
    await expect(service.getForPlugin("poll-plugin", "cm3x")).rejects.toMatchObject({
      code: ErrorCode.EMBED_NOT_FOUND,
    });
  });
});
