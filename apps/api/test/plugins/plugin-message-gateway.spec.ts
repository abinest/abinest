import { ErrorCode } from "@abinest/contracts";

import { MessagesService } from "../../src/messages/messages.service";
import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/messages/mention-notifier", () => ({
  MentionNotifier: class MentionNotifier {},
}));

describe("PluginMessageGateway", () => {
  it("forwards pluginId after configure", () => {
    const gateway = new PluginMessageGateway();
    const send = jest.fn();
    gateway.configure(send);
    gateway.sendMessage("hello", { roomId: "room-1", body: "selam" });
    expect(send).toHaveBeenCalledWith("hello", { roomId: "room-1", body: "selam" });
  });

  it("rejects a send into a plugin room and stores nothing", async () => {
    const prisma = {
      pluginInstall: { findUnique: jest.fn().mockResolvedValue({ personaUserId: "bot-1" }) },
      room: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: "room-board", kind: "PLUGIN", archivedAt: null }),
      },
      $transaction: jest.fn(),
    };
    const messages = new MessagesService(
      prisma as unknown as PrismaService,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const gateway = new PluginMessageGateway();
    gateway.configure((pluginId, input) =>
      messages.createForPlugin(pluginId, input.roomId, input.body),
    );

    await expect(
      gateway.sendMessage("hello", { roomId: "room-board", body: "selam" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_KIND_INVALID });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("throws before configure", () => {
    const gateway = new PluginMessageGateway();
    expect(() => gateway.sendMessage("hello", { roomId: "room-1", body: "selam" })).toThrow(
      /not configured/,
    );
  });
});
