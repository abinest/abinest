import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginRoomEventsService } from "../../src/plugin-room-events/plugin-room-events.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

function codeOf(error: unknown): string | undefined {
  return error instanceof AppException ? error.code : undefined;
}

describe("PluginRoomEventsService.publish", () => {
  const prisma = { room: { findUnique: jest.fn() } };
  const realtime = { emitPluginEvent: jest.fn() };
  const service = new PluginRoomEventsService(
    prisma as unknown as PrismaService,
    realtime as never,
  );
  const input = { roomId: "r5", event: "card.moved", data: { cardId: "c1", column: "done" } };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.room.findUnique.mockResolvedValue({ kind: "PLUGIN", pluginId: "board-plugin" });
  });

  describe("accepted publish", () => {
    it("emits one event for the room under the calling plugin", async () => {
      await expect(service.publish("board-plugin", input)).resolves.toBeUndefined();

      expect(realtime.emitPluginEvent).toHaveBeenCalledTimes(1);
      expect(realtime.emitPluginEvent).toHaveBeenCalledWith({
        type: "plugin.event",
        roomId: "r5",
        pluginId: "board-plugin",
        event: "card.moved",
        data: { cardId: "c1", column: "done" },
      });
    });

    it("reads only the room kind and owner", async () => {
      await service.publish("board-plugin", input);

      expect(prisma.room.findUnique).toHaveBeenCalledWith({
        where: { id: "r5" },
        select: { kind: true, pluginId: true },
      });
    });

    it("ignores a plugin id the plugin puts in its input", async () => {
      const forged = { ...input, pluginId: "kanban-plugin" };

      await service.publish("board-plugin", forged);

      expect(realtime.emitPluginEvent).toHaveBeenCalledWith(
        expect.objectContaining({ pluginId: "board-plugin" }),
      );
    });

    it("accepts an archived own room", async () => {
      prisma.room.findUnique.mockResolvedValue({
        kind: "PLUGIN",
        pluginId: "board-plugin",
        archivedAt: new Date(),
      });

      await expect(service.publish("board-plugin", input)).resolves.toBeUndefined();
      expect(realtime.emitPluginEvent).toHaveBeenCalledTimes(1);
    });

    it("accepts data at the byte limit", async () => {
      const overhead = JSON.stringify({ v: "" }).length;
      const data = { v: "x".repeat(4096 - overhead) };

      await expect(service.publish("board-plugin", { ...input, data })).resolves.toBeUndefined();
    });
  });

  describe("room checks", () => {
    it.each(["CHAT", "GROUP", "PRIVATE", "ANNOUNCEMENT"])("rejects a %s room", async (kind) => {
      prisma.room.findUnique.mockResolvedValue({ kind, pluginId: null });

      const error = await service.publish("board-plugin", input).catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.ROOM_KIND_INVALID);
      expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
    });

    it("rejects another plugin's room as not found", async () => {
      prisma.room.findUnique.mockResolvedValue({ kind: "PLUGIN", pluginId: "kanban-plugin" });

      const error = await service.publish("board-plugin", input).catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.ROOM_NOT_FOUND);
      expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
    });

    it("rejects an unknown room", async () => {
      prisma.room.findUnique.mockResolvedValue(null);

      const error = await service.publish("board-plugin", input).catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.ROOM_NOT_FOUND);
      expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
    });
  });

  describe("validation", () => {
    const longName = "x".repeat(65);

    it.each(["Card.Moved", "card..moved", ".moved", "", longName])(
      "rejects event name %j",
      async (event) => {
        const error = await service
          .publish("board-plugin", { ...input, event })
          .catch((e: unknown) => e);

        expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
        expect(prisma.room.findUnique).not.toHaveBeenCalled();
        expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
      },
    );

    it("rejects data over 4096 bytes", async () => {
      const data = { v: "x".repeat(5000) };

      const error = await service
        .publish("board-plugin", { ...input, data })
        .catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
      expect(prisma.room.findUnique).not.toHaveBeenCalled();
      expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
    });

    it.each([[[]], ["text"], [null], [1]])("rejects non-object data %j", async (data) => {
      const error = await service
        .publish("board-plugin", { ...input, data: data as never })
        .catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
      expect(realtime.emitPluginEvent).not.toHaveBeenCalled();
    });

    it("rejects a room id that is not a string", async () => {
      const error = await service
        .publish("board-plugin", { ...input, roomId: 5 as never })
        .catch((e: unknown) => e);

      expect(codeOf(error)).toBe(ErrorCode.VALIDATION_FAILED);
      expect(prisma.room.findUnique).not.toHaveBeenCalled();
    });
  });
});
