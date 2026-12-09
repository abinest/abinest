import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  createAnnouncementReplySchema,
  createAnnouncementRootSchema,
  createChatMessageSchema,
  createMessageSchema,
  defaultStatusForCode,
  ErrorCode,
  messageSchema,
  type MessageListQuery,
  serializeInlineToken,
  updateAnnouncementRootSchema,
  updateChatMessageSchema,
  updateMessageSchema,
  type UploadLimits,
} from "@abinest/contracts";
import { Reflector } from "@nestjs/core";
import { type EventEmitter2 } from "@nestjs/event-emitter";

import { IS_PUBLIC_KEY } from "../../src/auth/decorators/public.decorator";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { AppException } from "../../src/common/errors/app.exception";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MESSAGE_CREATED_EVENT } from "../../src/messages/message-events";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesController } from "../../src/messages/messages.controller";
import { MessagesService } from "../../src/messages/messages.service";
import { type MessageCreateAuthor } from "../../src/messages/messages.types";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("../../src/messages/mention-notifier", () => ({
  MentionNotifier: class MentionNotifier {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

function asUser(id: string): MessageCreateAuthor {
  return { userId: id, role: "USER" };
}

function author(id = "user-a", avatarUpdatedAt: Date | string | null = null) {
  return { id, email: `${id}@example.com`, name: id, avatarUpdatedAt };
}

function announcementRoom(overrides: Record<string, unknown> = {}) {
  return {
    id: "room-announce",
    workspaceId: "ws-1",
    name: "Duyurular",
    slug: "duyurular",
    kind: "ANNOUNCEMENT" as const,
    position: 0,
    archivedAt: null as Date | null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt,
    workspace: {
      projectId: "project-1",
      project: { id: "project-1", slug: "xxx" },
    },
    ...overrides,
  };
}

function chatRoom(overrides: Record<string, unknown> = {}) {
  return {
    ...announcementRoom(),
    id: "room-chat",
    name: "Dev Chat",
    slug: "dev-chat",
    kind: "CHAT" as const,
    ...overrides,
  };
}

function privateRoom() {
  return {
    id: "priv-1",
    workspaceId: null,
    name: "private",
    slug: "private",
    kind: "PRIVATE" as const,
    position: null as number | null,
    archivedAt: null as Date | null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt,
    workspace: null,
  };
}

function messageRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "msg-1",
    roomId: "room-chat",
    authorId: "user-a",
    parentId: null as string | null,
    title: "" as string | null,
    body: "merhaba",
    sequence: 1,
    lastActivityAt: createdAt,
    createdAt,
    updatedAt,
    editedAt: null as Date | null,
    author: author(),
    mentions: [] as [],
    parent: null as {
      id: string;
      body: string;
      author: ReturnType<typeof author>;
    } | null,
    ...overrides,
  };
}

function listQuery(): MessageListQuery {
  return { limit: 20, sort: [] };
}

describe("message body schemas", () => {
  it("accepts an optional parent on a chat body and rejects a title", () => {
    expect(createChatMessageSchema.safeParse({ body: "merhaba", title: "Hi" }).success).toBe(false);
    expect(createChatMessageSchema.safeParse({ body: "merhaba", parentId: "x" }).success).toBe(
      true,
    );
    expect(createChatMessageSchema.safeParse({ body: "merhaba" }).success).toBe(true);
  });

  it("rejects parentId on a chat patch body", () => {
    expect(updateChatMessageSchema.safeParse({ body: "merhaba" }).success).toBe(true);
    expect(updateChatMessageSchema.safeParse({ body: "merhaba", parentId: "x" }).success).toBe(
      false,
    );
  });

  it("requires a title on an announcement root and a parent on a reply", () => {
    expect(
      createAnnouncementRootSchema.safeParse({ title: "Ogle yemegi", body: "gel" }).success,
    ).toBe(true);
    expect(createAnnouncementRootSchema.safeParse({ body: "gel" }).success).toBe(false);
    expect(
      createAnnouncementReplySchema.safeParse({ parentId: "root-1", body: "ben de gelirim" })
        .success,
    ).toBe(true);
    expect(createAnnouncementReplySchema.safeParse({ body: "ben de gelirim" }).success).toBe(false);
  });

  it("accepts a unified create body", () => {
    expect(createMessageSchema.safeParse({ body: "selam" }).success).toBe(true);
    expect(createMessageSchema.safeParse({ title: "Ogle yemegi" }).success).toBe(true);
    expect(createMessageSchema.safeParse({ parentId: "root-1", body: "ok" }).success).toBe(true);
  });

  it("maps FILE_IN_USE to 409", () => {
    expect(ErrorCode.FILE_IN_USE).toBe("FILE_IN_USE");
    expect(defaultStatusForCode(ErrorCode.FILE_IN_USE)).toBe(409);
  });

  it("accepts a file-only chat, a body-only chat, and an empty attachments array", () => {
    expect(createChatMessageSchema.safeParse({ body: "", fileIds: ["file-1"] }).success).toBe(true);
    expect(createChatMessageSchema.safeParse({ fileIds: ["file-1"] }).success).toBe(true);
    expect(createChatMessageSchema.safeParse({ body: "merhaba" }).success).toBe(true);
    expect(createChatMessageSchema.safeParse({ body: "" }).success).toBe(false);
    expect(createChatMessageSchema.safeParse({ fileIds: ["file-1", "file-1"] }).success).toBe(
      false,
    );
    expect(createMessageSchema.safeParse({ fileIds: ["file-1", "file-1"] }).success).toBe(false);
    expect(
      createAnnouncementReplySchema.safeParse({ parentId: "root-1", fileIds: ["file-1"] }).success,
    ).toBe(true);

    const parsed = messageSchema.safeParse({
      id: "m",
      roomId: "r",
      parentId: null,
      title: "",
      body: "hi",
      sequence: 1,
      lastActivityAt: "2026-01-02T00:00:00.000Z",
      kind: "USER",
      systemEvent: null,
      author: { id: "u", email: "u@example.com", name: "U", avatarUpdatedAt: null },
      subject: null,
      call: null,
      mentions: [],
      replyTo: null,
      attachments: [],
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      editedAt: null,
      embeds: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects fileIds on patch schemas", () => {
    expect(
      updateChatMessageSchema.safeParse({ body: "merhaba", fileIds: ["file-1"] }).success,
    ).toBe(false);
    expect(updateMessageSchema.safeParse({ body: "merhaba", fileIds: ["file-1"] }).success).toBe(
      false,
    );
    expect(
      updateAnnouncementRootSchema.safeParse({ title: "Baslik", fileIds: ["file-1"] }).success,
    ).toBe(false);
  });
});

describe("MessagesService", () => {
  const prisma = {
    room: { findUnique: jest.fn(), update: jest.fn() },
    membership: { findUnique: jest.fn() },
    pluginInstall: { findUnique: jest.fn() },
    pluginEmbed: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
    roomParticipant: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    message: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      groupBy: jest.fn(),
    },
    messageMention: { createMany: jest.fn(), deleteMany: jest.fn() },
    messageAttachment: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    file: { findMany: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };

  const realtime = {
    emitToUser: jest.fn(),
    emitMessageCreated: jest.fn(),
    emitMessageUpdated: jest.fn(),
    emitDirectoryChanged: jest.fn(),
  };
  const storage = { getObject: jest.fn(), deleteObjects: jest.fn() };
  const mentionNotifier = { messageMentioned: jest.fn().mockResolvedValue(undefined) };
  const uploadLimits: Partial<UploadLimits> = {};
  const messageFiles = new MessageFilesService(
    prisma as unknown as PrismaService,
    storage as never,
    fakeFilesSettings(uploadLimits),
  );
  const pluginEvents = {
    emit: jest.fn(),
  };
  const createGuards = new MessageCreateGuards();
  const guard = { assertCanCreate: jest.fn() };
  createGuards.register(guard);
  const service = new MessagesService(
    prisma as unknown as PrismaService,
    realtime as never,
    mentionNotifier as never,
    messageFiles,
    pluginEvents as unknown as EventEmitter2,
    createGuards,
    new PluginEmbedsService(prisma as unknown as PrismaService, realtime as never),
  );

  beforeEach(() => {
    jest.clearAllMocks();
    uploadLimits.maxAttachments = null;
    pluginEvents.emit.mockReset();
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    prisma.room.update.mockResolvedValue({ lastMessageSequence: 1 });
    prisma.roomParticipant.findMany.mockResolvedValue([]);
    prisma.message.groupBy.mockResolvedValue([]);
  });

  function stubWorkspaceRoom(
    room: ReturnType<typeof chatRoom> | ReturnType<typeof announcementRoom> = chatRoom(),
  ) {
    prisma.room.findUnique.mockResolvedValue(room);
    prisma.membership.findUnique.mockResolvedValue({
      role: "MEMBER",
      projectId: "project-1",
      userId: "user-a",
    });
  }

  function stubPrivate(participant: { id: string } | null) {
    prisma.room.findUnique.mockResolvedValue(privateRoom());
    prisma.roomParticipant.findUnique.mockResolvedValue(
      participant
        ? {
            id: participant.id,
            lastReadAt: null,
            lastReadSequence: 0,
            hiddenAt: null,
          }
        : null,
    );
  }

  it("lists chat messages as a flat newest-first stream", async () => {
    stubWorkspaceRoom();
    prisma.message.findMany.mockResolvedValue([
      messageRow({ id: "m3", body: "üç" }),
      messageRow({ id: "m2", body: "iki" }),
      messageRow({ id: "m1", body: "bir" }),
    ]);

    const page = await service.list("user-a", "room-chat", listQuery());

    expect(page.data).toHaveLength(3);
    expect(page.data.map((row) => row.parentId)).toEqual([null, null, null]);
    expect(page.data.map((row) => row.title)).toEqual(["", "", ""]);
    expect(page.data.every((row) => row.author.avatarUpdatedAt === null)).toBe(true);
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { roomId: "room-chat" },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 21,
      }),
    );
  });

  it("includes author avatarUpdatedAt when the stamp is set", async () => {
    stubWorkspaceRoom();
    const stamp = new Date("2026-04-01T00:00:00.000Z");
    prisma.message.findMany.mockResolvedValue([
      messageRow({ id: "m1", author: author("user-b", stamp) }),
    ]);

    const page = await service.list("user-a", "room-chat", listQuery());

    expect(page.data[0]?.author.avatarUpdatedAt).toBe("2026-04-01T00:00:00.000Z");
  });

  it("lists only announcement roots", async () => {
    stubWorkspaceRoom(announcementRoom());
    prisma.message.findMany.mockResolvedValue([
      messageRow({ id: "root-1", roomId: "room-announce", title: "A", body: "" }),
      messageRow({ id: "root-2", roomId: "room-announce", title: "B", body: "" }),
    ]);

    const page = await service.list("user-a", "room-announce", listQuery());

    expect(page.data).toHaveLength(2);
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { roomId: "room-announce", parentId: null },
      }),
    );
  });

  it("hides a private room from a non-participant", async () => {
    stubPrivate(null);

    await expect(service.list("user-c", "priv-1", listQuery())).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
    expect(prisma.message.findMany).not.toHaveBeenCalled();
  });

  it("lets a member post a chat message", async () => {
    stubWorkspaceRoom();
    const row = messageRow();
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    const message = await service.create(asUser("user-a"), "room-chat", { body: "merhaba" });

    expect(message.body).toBe("merhaba");
    expect(message.title).toBe("");
    expect(message.parentId).toBeNull();
    expect(message.mentions).toEqual([]);
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          roomId: "room-chat",
          authorId: "user-a",
          parentId: null,
          title: "",
          body: "merhaba",
          sequence: 1,
        }) as unknown,
      }),
    );
    expect(realtime.emitMessageCreated).toHaveBeenCalled();
  });

  it("lets a plugin persona send in chat without membership", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: "bot-1" });
    prisma.room.findUnique.mockResolvedValue(chatRoom());
    const row = messageRow({
      id: "msg-bot",
      authorId: "bot-1",
      body: "Hello",
      author: author("bot-1"),
    });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    const message = await service.createForPlugin("hello", "room-chat", "Hello");

    expect(message.body).toBe("Hello");
    expect(message.author.id).toBe("bot-1");
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          roomId: "room-chat",
          authorId: "bot-1",
          body: "Hello",
        }) as unknown,
      }),
    );
    expect(realtime.emitMessageCreated).toHaveBeenCalledWith(
      expect.objectContaining({ type: "message.created", roomId: "room-chat" }),
    );
  });

  describe("plugin embed tokens", () => {
    const token = "Lunch? <plugin:cm3x>";

    beforeEach(() => {
      prisma.pluginEmbed.findMany.mockResolvedValue([
        { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81", roomId: "room-chat" },
      ]);
    });

    it("lets a member post a token whose embed belongs to the room", async () => {
      stubWorkspaceRoom();
      const row = messageRow({ body: token });
      prisma.message.create.mockResolvedValue(row);
      prisma.message.findUniqueOrThrow.mockResolvedValue(row);

      const message = await service.create(asUser("user-a"), "room-chat", { body: token });

      expect(message.body).toBe(token);
      // One query validates the token in the transaction, one loads the card for the response.
      expect(prisma.pluginEmbed.findMany).toHaveBeenCalledTimes(2);
      expect(prisma.message.create).toHaveBeenCalled();
    });

    it("rejects a token from another room and stores nothing", async () => {
      stubWorkspaceRoom();
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "other-room" }]);

      await expect(
        service.create(asUser("user-a"), "room-chat", { body: token }),
      ).rejects.toMatchObject({ code: ErrorCode.EMBED_INVALID });
      expect(prisma.message.create).not.toHaveBeenCalled();
      expect(realtime.emitMessageCreated).not.toHaveBeenCalled();
    });

    it("rejects an unknown embed id", async () => {
      stubWorkspaceRoom();
      prisma.pluginEmbed.findMany.mockResolvedValue([]);

      await expect(
        service.create(asUser("user-a"), "room-chat", { body: "<plugin:nope>" }),
      ).rejects.toMatchObject({ code: ErrorCode.EMBED_INVALID });
      expect(prisma.message.create).not.toHaveBeenCalled();
    });

    it("does not query embeds for a body without plugin tokens or with one in code", async () => {
      stubWorkspaceRoom();
      const row = messageRow();
      prisma.message.create.mockResolvedValue(row);
      prisma.message.findUniqueOrThrow.mockResolvedValue(row);

      await service.create(asUser("user-a"), "room-chat", { body: "merhaba" });
      await service.create(asUser("user-a"), "room-chat", { body: "`<plugin:nope>`" });

      expect(prisma.pluginEmbed.findMany).not.toHaveBeenCalled();
    });

    it("rejects a patch that adds a foreign-room token and keeps the body", async () => {
      stubWorkspaceRoom();
      prisma.message.findUnique.mockResolvedValueOnce(messageRow());
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "other-room" }]);

      await expect(service.update("user-a", "msg-1", { body: token })).rejects.toMatchObject({
        code: ErrorCode.EMBED_INVALID,
      });
      expect(prisma.message.update).not.toHaveBeenCalled();
    });

    it("accepts a patch that adds a token from the same room", async () => {
      stubWorkspaceRoom();
      const updated = messageRow({ body: token, editedAt: new Date("2026-01-04T00:00:00.000Z") });
      prisma.message.findUnique.mockResolvedValueOnce(messageRow());
      prisma.message.update.mockResolvedValue(updated);
      prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

      const message = await service.update("user-a", "msg-1", { body: token });

      expect(message.body).toBe(token);
      expect(prisma.message.update).toHaveBeenCalled();
    });

    it("validates plugin sends the same way", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: "bot-1" });
      prisma.room.findUnique.mockResolvedValue(chatRoom());
      prisma.pluginEmbed.findMany.mockResolvedValue([{ id: "cm3x", roomId: "other-room" }]);

      await expect(service.createForPlugin("hello", "room-chat", token)).rejects.toMatchObject({
        code: ErrorCode.EMBED_INVALID,
      });
      expect(prisma.message.create).not.toHaveBeenCalled();
    });
  });

  it("does not persist a plugin send without persona, in private, or in archived chat", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: null });
    await expect(service.createForPlugin("hello", "room-chat", "Hello")).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_NOT_FOUND,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();

    prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: "bot-1" });
    prisma.room.findUnique.mockResolvedValue(privateRoom());
    await expect(service.createForPlugin("hello", "priv-1", "Hello")).rejects.toMatchObject({
      code: ErrorCode.ROOM_KIND_INVALID,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();

    prisma.room.findUnique.mockResolvedValue(
      chatRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }),
    );
    await expect(service.createForPlugin("hello", "room-chat", "Hello")).rejects.toMatchObject({
      code: ErrorCode.ROOM_ARCHIVED,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("returns the member command and later persists the hello persona reply", async () => {
    stubWorkspaceRoom();
    prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: "bot-1" });
    const memberRow = messageRow({ body: "<command:hello>" });
    const botRow = messageRow({
      id: "msg-bot",
      authorId: "bot-1",
      body: "Hello",
      author: author("bot-1"),
      sequence: 2,
    });
    prisma.message.create.mockResolvedValueOnce(memberRow).mockResolvedValueOnce(botRow);
    prisma.message.findUniqueOrThrow.mockResolvedValueOnce(memberRow).mockResolvedValueOnce(botRow);
    prisma.room.update
      .mockResolvedValueOnce({ lastMessageSequence: 1 })
      .mockResolvedValueOnce({ lastMessageSequence: 2 });

    let reply: Promise<unknown> = Promise.resolve();
    pluginEvents.emit.mockImplementation(
      (event: string, payload: { room: { id: string }; message: { body: string } }) => {
        if (event === MESSAGE_CREATED_EVENT && payload.message.body.trim() === "<command:hello>") {
          reply = service.createForPlugin("hello", payload.room.id, "Hello");
        }
      },
    );

    const member = await service.create(asUser("user-a"), "room-chat", { body: "<command:hello>" });
    expect(member.body).toBe("<command:hello>");
    expect(member.author.id).toBe("user-a");
    await reply;

    expect(prisma.message.create).toHaveBeenCalledTimes(2);
    expect(realtime.emitMessageCreated).toHaveBeenCalledTimes(2);
  });

  it("emits message.created after a chat create", async () => {
    stubWorkspaceRoom();
    const row = messageRow({ body: "<command:hello>" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    const created = await service.create(asUser("user-a"), "room-chat", {
      body: "<command:hello>",
    });
    expect(created.body).toBe("<command:hello>");
    expect(pluginEvents.emit).toHaveBeenCalledTimes(1);
    const emitArg: unknown = (pluginEvents.emit.mock.calls as unknown[][])[0];
    expect(emitArg).toMatchObject([
      MESSAGE_CREATED_EVENT,
      {
        room: { id: "room-chat", kind: "CHAT" },
        message: { body: "<command:hello>", author: { id: "user-a" } },
        author: { userId: "user-a", role: "USER" },
      },
    ]);
  });

  it("emits the BOT persona as the author of a plugin message", async () => {
    stubWorkspaceRoom();
    prisma.pluginInstall.findUnique.mockResolvedValue({ personaUserId: "bot-1" });
    const row = messageRow({ id: "msg-bot", authorId: "bot-1", author: author("bot-1") });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    await service.createForPlugin("hello", "room-chat", "Hello");

    expect(pluginEvents.emit).toHaveBeenCalledWith(
      MESSAGE_CREATED_EVENT,
      expect.objectContaining({ author: { userId: "bot-1", role: "BOT" } }),
    );
  });

  it("runs the create guards before persisting and blocks a rejected create", async () => {
    stubWorkspaceRoom();
    guard.assertCanCreate.mockRejectedValueOnce(
      new AppException(ErrorCode.COMMAND_INVALID, { detail: "no" }),
    );

    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "x" }),
    ).rejects.toMatchObject({
      code: ErrorCode.COMMAND_INVALID,
    });
    expect(guard.assertCanCreate).toHaveBeenCalledWith({
      author: { userId: "user-a", role: "USER" },
      room: expect.objectContaining({ id: "room-chat", kind: "CHAT" }) as unknown,
      body: "x",
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(pluginEvents.emit).not.toHaveBeenCalled();
  });

  it("does not run create guards on patch", async () => {
    stubWorkspaceRoom();
    const existing = messageRow({ body: "a" });
    const updated = messageRow({ body: "b", editedAt: new Date("2026-01-04T00:00:00.000Z") });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    await service.update("user-a", "msg-1", { body: "b" });
    expect(guard.assertCanCreate).not.toHaveBeenCalled();
    expect(pluginEvents.emit).not.toHaveBeenCalled();
  });

  it("sets mentioned from in-transaction mention rows and skips the author", async () => {
    stubWorkspaceRoom();
    const row = messageRow({ body: `hi ${serializeInlineToken("mention", "user-b")}` });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);
    prisma.roomParticipant.findMany.mockResolvedValue([
      { userId: "user-a", lastReadSequence: 0 },
      { userId: "user-b", lastReadSequence: 4 },
    ]);

    await service.create(asUser("user-a"), "room-chat", {
      body: `hi ${serializeInlineToken("mention", "user-b")}`,
    });

    expect(realtime.emitToUser).toHaveBeenCalledTimes(1);
    expect(realtime.emitToUser).toHaveBeenCalledWith("user-b", {
      type: "room.unread.updated",
      roomId: "room-chat",
      unreadCount: 0,
      lastMessageSequence: 1,
      mentioned: true,
    });
    expect(realtime.emitToUser).not.toHaveBeenCalledWith("user-a", expect.anything());

    realtime.emitToUser.mockClear();
    prisma.roomParticipant.findMany.mockResolvedValue([{ userId: "user-b", lastReadSequence: 4 }]);
    const plain = messageRow({ body: "merhaba" });
    prisma.message.create.mockResolvedValue(plain);
    prisma.message.findUniqueOrThrow.mockResolvedValue(plain);
    await service.create(asUser("user-a"), "room-chat", { body: "merhaba" });
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      "user-b",
      expect.objectContaining({ mentioned: false }),
    );

    realtime.emitToUser.mockClear();
    const everyone = messageRow({ body: "hey <mention:everyone>" });
    prisma.message.create.mockResolvedValue(everyone);
    prisma.message.findUniqueOrThrow.mockResolvedValue(everyone);
    await service.create(asUser("user-a"), "room-chat", { body: "hey <mention:everyone>" });
    expect(realtime.emitToUser).toHaveBeenCalledWith(
      "user-b",
      expect.objectContaining({ mentioned: true }),
    );
  });

  it("rejects a title on a chat room", async () => {
    stubWorkspaceRoom();

    await expect(
      service.create(asUser("user-a"), "room-chat", { title: "Ogle yemegi", body: "gel" }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("lets a member quote another chat message", async () => {
    stubWorkspaceRoom();
    const parent = messageRow({ id: "parent-1", body: "bak su bug" });
    prisma.message.findFirst.mockResolvedValue(parent);
    const quoted = messageRow({
      id: "quote-1",
      parentId: "parent-1",
      body: "hangi dosya?",
      parent,
    });
    prisma.message.create.mockResolvedValue(quoted);
    prisma.message.findUniqueOrThrow.mockResolvedValue(quoted);

    const message = await service.create(asUser("user-a"), "room-chat", {
      parentId: "parent-1",
      body: "hangi dosya?",
    });

    expect(message.parentId).toBe("parent-1");
    expect(message.replyTo?.id).toBe("parent-1");
    expect(message.replyTo?.author.id).toBe("user-a");
    expect(message.replyTo?.bodyPreview).toBe("bak su bug");
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ parentId: "parent-1", body: "hangi dosya?" }) as unknown,
      }),
    );
    expect(prisma.message.update).not.toHaveBeenCalled();
    expect(realtime.emitMessageCreated).toHaveBeenCalledWith(
      expect.objectContaining({ threadId: null, threadLastActivityAt: null }),
    );
  });

  it("lets a member quote a quoted chat message", async () => {
    stubWorkspaceRoom();
    const parent = messageRow({
      id: "quote-1",
      parentId: "parent-1",
      body: "hangi dosya?",
    });
    prisma.message.findFirst.mockResolvedValue(parent);
    const nested = messageRow({
      id: "quote-2",
      parentId: "quote-1",
      body: "login.ts",
      parent,
    });
    prisma.message.create.mockResolvedValue(nested);
    prisma.message.findUniqueOrThrow.mockResolvedValue(nested);

    const message = await service.create(asUser("user-a"), "room-chat", {
      parentId: "quote-1",
      body: "login.ts",
    });

    expect(message.parentId).toBe("quote-1");
    expect(message.replyTo?.id).toBe("quote-1");
    expect(message.replyTo?.bodyPreview).toBe("hangi dosya?");
  });

  it("lets a member quote their own chat message", async () => {
    stubWorkspaceRoom();
    const parent = messageRow({ id: "own-1", authorId: "user-a", body: "merhaba" });
    prisma.message.findFirst.mockResolvedValue(parent);
    const quoted = messageRow({
      id: "own-quote",
      parentId: "own-1",
      body: "tekrar",
      parent,
    });
    prisma.message.create.mockResolvedValue(quoted);
    prisma.message.findUniqueOrThrow.mockResolvedValue(quoted);

    const message = await service.create(asUser("user-a"), "room-chat", {
      parentId: "own-1",
      body: "tekrar",
    });

    expect(message.parentId).toBe("own-1");
    expect(message.replyTo?.id).toBe("own-1");
  });

  it("rejects an unknown chat quote parent", async () => {
    stubWorkspaceRoom();
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(
      service.create(asUser("user-a"), "room-chat", { parentId: "missing", body: "yanit" }),
    ).rejects.toMatchObject({ code: ErrorCode.MESSAGE_NOT_FOUND });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects a chat quote parent from another room", async () => {
    stubWorkspaceRoom();
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(
      service.create(asUser("user-a"), "room-chat", { parentId: "other-room-msg", body: "yanit" }),
    ).rejects.toMatchObject({ code: ErrorCode.MESSAGE_NOT_FOUND });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("truncates a long replyTo bodyPreview", async () => {
    stubWorkspaceRoom();
    const longLine = `${"a".repeat(90)}\nsecond`;
    const parent = messageRow({ id: "parent-long", body: longLine });
    prisma.message.findFirst.mockResolvedValue(parent);
    const quoted = messageRow({
      id: "quote-long",
      parentId: "parent-long",
      body: "ok",
      parent,
    });
    prisma.message.create.mockResolvedValue(quoted);
    prisma.message.findUniqueOrThrow.mockResolvedValue(quoted);

    const message = await service.create(asUser("user-a"), "room-chat", {
      parentId: "parent-long",
      body: "ok",
    });

    expect(message.replyTo?.bodyPreview).toBe(`${"a".repeat(80)}…`);
  });

  it("rejects a chat post in an archived room", async () => {
    stubWorkspaceRoom(chatRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "merhaba" }),
    ).rejects.toMatchObject({
      code: ErrorCode.ROOM_ARCHIVED,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects an announcement root in an archived room", async () => {
    stubWorkspaceRoom(announcementRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(
      service.create(asUser("user-a"), "room-announce", { title: "Ogle yemegi" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_ARCHIVED });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects an announcement reply in an archived room", async () => {
    stubWorkspaceRoom(announcementRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(
      service.create(asUser("user-a"), "room-announce", { parentId: "root-1", body: "yanit" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_ARCHIVED });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("lets a member post an announcement root", async () => {
    stubWorkspaceRoom(announcementRoom());
    const row = messageRow({
      id: "root-1",
      roomId: "room-announce",
      title: "Ogle yemegi",
      body: "saat 12",
    });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    const message = await service.create(asUser("user-a"), "room-announce", {
      title: "Ogle yemegi",
      body: "saat 12",
    });

    expect(message.title).toBe("Ogle yemegi");
    expect(message.parentId).toBeNull();
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: "Ogle yemegi",
          body: "saat 12",
          parentId: null,
        }) as unknown,
      }),
    );
  });

  it("stores an empty body for a title-only announcement root", async () => {
    stubWorkspaceRoom(announcementRoom());
    const row = messageRow({ roomId: "room-announce", title: "Ogle yemegi", body: "" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    await service.create(asUser("user-a"), "room-announce", { title: "Ogle yemegi" });

    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: "Ogle yemegi",
          body: "",
          parentId: null,
        }) as unknown,
      }),
    );
  });

  it("lets a member reply to an announcement root", async () => {
    stubWorkspaceRoom(announcementRoom());
    prisma.message.findFirst.mockResolvedValue(
      messageRow({ id: "root-1", roomId: "room-announce", title: "Ogle yemegi", body: "" }),
    );
    const reply = messageRow({
      id: "reply-1",
      roomId: "room-announce",
      parentId: "root-1",
      title: "",
      body: "ben de gelirim",
    });
    prisma.message.create.mockResolvedValue(reply);
    prisma.message.findUniqueOrThrow.mockResolvedValue(reply);
    prisma.message.update.mockResolvedValue(
      messageRow({
        id: "root-1",
        roomId: "room-announce",
        title: "Ogle yemegi",
        body: "",
        lastActivityAt: updatedAt,
      }),
    );

    const message = await service.create(asUser("user-a"), "room-announce", {
      parentId: "root-1",
      body: "ben de gelirim",
    });

    expect(message.parentId).toBe("root-1");
    expect(message.title).toBe("");
    expect(message.replyTo).toBeNull();
    expect(prisma.message.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "root-1" },
        data: { lastActivityAt: expect.any(Date) as Date },
      }),
    );
  });

  it("rejects a reply to a reply", async () => {
    stubWorkspaceRoom(announcementRoom());
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(
      service.create(asUser("user-a"), "room-announce", { parentId: "reply-1", body: "nested" }),
    ).rejects.toMatchObject({ code: ErrorCode.MESSAGE_NOT_FOUND });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("lets a private participant post a chat message", async () => {
    stubPrivate({ id: "part-a" });
    const row = messageRow({ roomId: "priv-1", body: "selam" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);
    prisma.roomParticipant.findMany.mockResolvedValue([{ userId: "user-a" }, { userId: "user-b" }]);
    prisma.roomParticipant.updateMany.mockResolvedValue({ count: 2 });

    const message = await service.create(asUser("user-a"), "priv-1", { body: "selam" });

    expect(message.body).toBe("selam");
    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          roomId: "priv-1",
          body: "selam",
          title: "",
          parentId: null,
        }) as unknown,
      }),
    );
    expect(prisma.roomParticipant.updateMany).toHaveBeenCalledWith({
      where: { roomId: "priv-1" },
      data: { hiddenAt: null },
    });
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-a", "user-b"], "priv-1");
    expect(realtime.emitMessageCreated).toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged.mock.invocationCallOrder[0]).toBeLessThan(
      realtime.emitMessageCreated.mock.invocationCallOrder[0],
    );
  });

  it("rejects a non-participant posting to a private room", async () => {
    stubPrivate(null);

    await expect(
      service.create(asUser("user-c"), "priv-1", { body: "selam" }),
    ).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("does not clear hidden state for group messages", async () => {
    prisma.room.findUnique.mockResolvedValue({
      ...privateRoom(),
      id: "group-1",
      kind: "GROUP" as const,
      name: "Sprint",
      slug: "sprint",
    });
    prisma.roomParticipant.findUnique.mockResolvedValue({
      id: "part-a",
      role: "MEMBER",
      lastReadAt: null,
      lastReadSequence: 0,
      hiddenAt: null,
    });
    prisma.roomParticipant.findMany.mockResolvedValue([
      { userId: "user-a", lastReadSequence: 0 },
      { userId: "user-b", lastReadSequence: 0 },
    ]);
    const row = messageRow({ roomId: "group-1", body: "selam" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    await service.create(asUser("user-a"), "group-1", { body: "selam" });

    expect(prisma.roomParticipant.updateMany).not.toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(["user-a", "user-b"], "group-1");
  });

  it("keeps private hidden state when message create fails", async () => {
    stubPrivate({ id: "part-a" });
    prisma.message.create.mockRejectedValue(new Error("write failed"));

    await expect(service.create(asUser("user-a"), "priv-1", { body: "selam" })).rejects.toThrow(
      "write failed",
    );
    expect(prisma.roomParticipant.updateMany).not.toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged).not.toHaveBeenCalled();
    expect(realtime.emitMessageCreated).not.toHaveBeenCalled();
  });

  it("lists announcement replies oldest first", async () => {
    stubWorkspaceRoom(announcementRoom());
    prisma.message.findUnique.mockResolvedValue(
      messageRow({ id: "root-1", roomId: "room-announce", title: "Ogle yemegi", parentId: null }),
    );
    prisma.message.findMany.mockResolvedValue([
      messageRow({ id: "r1", roomId: "room-announce", parentId: "root-1", body: "a" }),
      messageRow({ id: "r2", roomId: "room-announce", parentId: "root-1", body: "b" }),
    ]);

    const page = await service.listReplies("user-a", "root-1", listQuery());

    expect(page.data).toHaveLength(2);
    expect(prisma.message.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { roomId: "room-announce", parentId: "root-1" },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    );
  });

  it("rejects replies for an unknown root", async () => {
    prisma.message.findUnique.mockResolvedValue(null);

    await expect(service.listReplies("user-a", "missing", listQuery())).rejects.toMatchObject({
      code: ErrorCode.MESSAGE_NOT_FOUND,
    });
  });

  it("rejects listing replies on a chat room", async () => {
    stubWorkspaceRoom();
    prisma.message.findUnique.mockResolvedValue(messageRow({ id: "msg-1", roomId: "room-chat" }));

    await expect(service.listReplies("user-a", "msg-1", listQuery())).rejects.toMatchObject({
      code: ErrorCode.ROOM_KIND_INVALID,
    });
  });

  it("keeps a plugin room free of messages", async () => {
    prisma.room.findUnique.mockResolvedValue(
      chatRoom({
        id: "room-board",
        kind: "PLUGIN",
        pluginId: "board-plugin",
        pluginRoomType: "board",
      }),
    );
    prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER" });
    prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });
    prisma.message.findUnique.mockResolvedValue(messageRow({ roomId: "room-board" }));
    const rejected = { code: ErrorCode.ROOM_KIND_INVALID };

    await expect(service.list("user-a", "room-board", listQuery())).rejects.toMatchObject(rejected);
    await expect(
      service.create(asUser("user-a"), "room-board", { body: "merhaba" }),
    ).rejects.toMatchObject(rejected);
    await expect(service.listReplies("user-a", "msg-1", listQuery())).rejects.toMatchObject(
      rejected,
    );

    expect(prisma.message.findMany).not.toHaveBeenCalled();
    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(guard.assertCanCreate).not.toHaveBeenCalled();
  });

  it("reads a chat message by id", async () => {
    stubWorkspaceRoom();
    prisma.message.findUnique.mockResolvedValue(messageRow());

    const message = await service.get("user-a", "msg-1");

    expect(message.id).toBe("msg-1");
    expect(message.roomId).toBe("room-chat");
    expect(message.parentId).toBeNull();
    expect(message.replyTo).toBeNull();
    expect(message.body).toBe("merhaba");
  });

  it("reads a quoted chat message by id", async () => {
    stubWorkspaceRoom();
    const parent = messageRow({ id: "parent-1", body: "bak su bug" });
    prisma.message.findUnique.mockResolvedValue(
      messageRow({
        id: "quote-1",
        parentId: "parent-1",
        body: "hangi dosya?",
        parent,
      }),
    );

    const message = await service.get("user-a", "quote-1");

    expect(message.parentId).toBe("parent-1");
    expect(message.replyTo?.id).toBe("parent-1");
    expect(message.replyTo?.bodyPreview).toBe("bak su bug");
  });

  it("reads a thread reply by id", async () => {
    stubWorkspaceRoom(announcementRoom());
    prisma.message.findUnique.mockResolvedValue(
      messageRow({
        id: "reply-1",
        roomId: "room-announce",
        parentId: "root-1",
        body: "ben de gelirim",
      }),
    );

    const message = await service.get("user-a", "reply-1");

    expect(message.id).toBe("reply-1");
    expect(message.roomId).toBe("room-announce");
    expect(message.parentId).toBe("root-1");
    expect(message.replyTo).toBeNull();
  });

  it("rejects an unknown message id", async () => {
    prisma.message.findUnique.mockResolvedValue(null);

    await expect(service.get("user-a", "missing")).rejects.toMatchObject({
      code: ErrorCode.MESSAGE_NOT_FOUND,
    });
    expect(prisma.room.findUnique).not.toHaveBeenCalled();
  });

  it("hides a private-room message from a non-participant", async () => {
    prisma.message.findUnique.mockResolvedValue(messageRow({ id: "priv-msg", roomId: "priv-1" }));
    stubPrivate(null);

    await expect(service.get("user-c", "priv-msg")).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
  });

  it("exposes patch but not delete", () => {
    expect(Object.getOwnPropertyNames(MessagesController.prototype)).toEqual(
      expect.arrayContaining(["get", "list", "listReplies", "create", "update"]),
    );
    expect(Object.getOwnPropertyNames(MessagesController.prototype)).not.toEqual(
      expect.arrayContaining(["remove", "delete"]),
    );
  });

  it("lets the author patch a chat body", async () => {
    stubWorkspaceRoom();
    const existing = messageRow();
    const updated = messageRow({
      body: "merhaba duzeltildi",
      editedAt: new Date("2026-01-04T00:00:00.000Z"),
    });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    const message = await service.update("user-a", "msg-1", { body: "merhaba duzeltildi" });

    expect(message.body).toBe("merhaba duzeltildi");
    expect(message.editedAt).toBe("2026-01-04T00:00:00.000Z");
    expect(message.sequence).toBe(1);
    expect(prisma.message.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "msg-1" },
        data: expect.objectContaining({
          body: "merhaba duzeltildi",
          title: "",
          editedAt: expect.any(Date) as Date,
        }) as unknown,
      }),
    );
    expect(prisma.messageMention.deleteMany).toHaveBeenCalledWith({
      where: { messageId: "msg-1" },
    });
    expect(realtime.emitMessageUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ type: "message.updated", roomId: "room-chat" }),
    );
    expect(realtime.emitToUser).not.toHaveBeenCalled();
  });

  it("lets the author patch an announcement root title", async () => {
    stubWorkspaceRoom(announcementRoom());
    const existing = messageRow({
      id: "root-1",
      roomId: "room-announce",
      title: "Eski",
      body: "govde",
    });
    const updated = messageRow({
      id: "root-1",
      roomId: "room-announce",
      title: "Yeni",
      body: "govde",
      editedAt: new Date("2026-01-04T00:00:00.000Z"),
    });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    const message = await service.update("user-a", "root-1", { title: "Yeni", body: "govde" });

    expect(message.title).toBe("Yeni");
    expect(message.body).toBe("govde");
    expect(message.editedAt).toBe("2026-01-04T00:00:00.000Z");
    expect(prisma.message.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ title: "Yeni", body: "govde" }) as unknown,
      }),
    );
  });

  it("no-ops an identical chat patch", async () => {
    stubWorkspaceRoom();
    const existing = messageRow();
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.findUniqueOrThrow.mockResolvedValue(existing);

    const message = await service.update("user-a", "msg-1", { body: "merhaba" });

    expect(message.body).toBe("merhaba");
    expect(message.editedAt).toBeNull();
    expect(prisma.message.update).not.toHaveBeenCalled();
    expect(prisma.messageMention.deleteMany).not.toHaveBeenCalled();
    expect(realtime.emitMessageUpdated).not.toHaveBeenCalled();
    expect(mentionNotifier.messageMentioned).not.toHaveBeenCalled();
  });

  it("rejects a patch from a non-author", async () => {
    stubWorkspaceRoom();
    prisma.message.findUnique.mockResolvedValueOnce(messageRow({ authorId: "user-b" }));

    await expect(service.update("user-a", "msg-1", { body: "hack" })).rejects.toMatchObject({
      code: ErrorCode.MESSAGE_NOT_FOUND,
    });
    expect(prisma.message.update).not.toHaveBeenCalled();
  });

  it("rejects a patch in an archived room", async () => {
    stubWorkspaceRoom(chatRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));
    prisma.message.findUnique.mockResolvedValueOnce(messageRow());

    await expect(service.update("user-a", "msg-1", { body: "merhaba" })).rejects.toMatchObject({
      code: ErrorCode.ROOM_ARCHIVED,
    });
    expect(prisma.message.update).not.toHaveBeenCalled();
  });

  it("rejects a blank chat body on patch", async () => {
    stubWorkspaceRoom();
    prisma.message.findUnique.mockResolvedValueOnce(messageRow());

    await expect(service.update("user-a", "msg-1", { body: "" })).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(prisma.message.update).not.toHaveBeenCalled();
  });

  it("notifies only newly added mention targets on patch", async () => {
    stubWorkspaceRoom();
    const existing = messageRow({
      body: "<mention:bob>",
      mentions: [{ kind: "USER", userId: "bob" }],
    });
    const updated = messageRow({
      body: "<mention:bob> <mention:carol>",
      editedAt: new Date("2026-01-04T00:00:00.000Z"),
    });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.roomParticipant.findMany.mockResolvedValue([
      { userId: "user-a" },
      { userId: "bob" },
      { userId: "carol" },
    ]);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    await service.update("user-a", "msg-1", {
      body: "<mention:bob> <mention:carol>",
    });

    expect(mentionNotifier.messageMentioned).toHaveBeenCalledWith(
      expect.objectContaining({
        mentionRows: expect.arrayContaining([
          { kind: "USER", userId: "bob" },
          { kind: "USER", userId: "carol" },
        ]) as unknown,
        previousMentionRows: [{ kind: "USER", userId: "bob" }],
      }),
    );
  });

  it("clears mention rows when an announcement root body becomes empty", async () => {
    stubWorkspaceRoom(announcementRoom());
    const existing = messageRow({
      id: "root-1",
      roomId: "room-announce",
      title: "Baslik",
      body: "<mention:bob>",
      mentions: [{ kind: "USER", userId: "bob" }],
    });
    const updated = messageRow({
      id: "root-1",
      roomId: "room-announce",
      title: "Baslik",
      body: "",
      editedAt: new Date("2026-01-04T00:00:00.000Z"),
    });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    await service.update("user-a", "root-1", { title: "Baslik" });

    expect(prisma.messageMention.deleteMany).toHaveBeenCalledWith({
      where: { messageId: "root-1" },
    });
    expect(prisma.messageMention.createMany).not.toHaveBeenCalled();
    expect(mentionNotifier.messageMentioned).not.toHaveBeenCalled();
  });

  function ownedFile(id: string) {
    return {
      id,
      uploadedById: "user-a",
      attachments: [] as { id: string }[],
    };
  }

  it("claims caller-owned files in request order", async () => {
    stubWorkspaceRoom();
    const row = messageRow({
      body: "bak",
      attachments: [
        {
          position: 0,
          file: {
            id: "file-1",
            originalName: "a.png",
            mimeType: "image/png",
            byteSize: 4,
            createdAt,
          },
        },
        {
          position: 1,
          file: {
            id: "file-2",
            originalName: "b.pdf",
            mimeType: "application/pdf",
            byteSize: 8,
            createdAt,
          },
        },
      ],
    });
    prisma.file.findMany.mockResolvedValue([ownedFile("file-2"), ownedFile("file-1")]);
    prisma.messageAttachment.createMany.mockResolvedValue({ count: 2 });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    const message = await service.create(asUser("user-a"), "room-chat", {
      body: "bak",
      fileIds: ["file-1", "file-2"],
    });

    expect(message.attachments.map((file) => file.id)).toEqual(["file-1", "file-2"]);
    expect(message.attachments[0]).not.toHaveProperty("storageKey");
    expect(prisma.messageAttachment.createMany).toHaveBeenCalledWith({
      data: [
        { messageId: "msg-1", fileId: "file-1", position: 0 },
        { messageId: "msg-1", fileId: "file-2", position: 1 },
      ],
    });
  });

  describe("attachment limit", () => {
    const createPaths = [
      ["a chat message", chatRoom(), { body: "bak" }],
      ["an announcement root", announcementRoom(), { title: "Ogle yemegi" }],
      ["an announcement reply", announcementRoom(), { parentId: "root-1", body: "bak" }],
    ] as const;

    function stubCreate(
      room: ReturnType<typeof chatRoom> | ReturnType<typeof announcementRoom>,
      fileIds: string[],
    ) {
      stubWorkspaceRoom(room);
      const row = messageRow({ roomId: room.id });
      prisma.file.findMany.mockResolvedValue(fileIds.map((id) => ownedFile(id)));
      prisma.messageAttachment.createMany.mockResolvedValue({ count: fileIds.length });
      prisma.message.findFirst.mockResolvedValue(messageRow({ id: "root-1", roomId: room.id }));
      prisma.message.create.mockResolvedValue(row);
      prisma.message.findUniqueOrThrow.mockResolvedValue(row);
      prisma.message.update.mockResolvedValue(messageRow({ id: "root-1", roomId: room.id }));
    }

    it.each(createPaths)(
      "rejects %s over the limit and persists nothing",
      async (_label, room, input) => {
        const fileIds = ["file-1", "file-2", "file-3"];
        stubCreate(room, fileIds);
        uploadLimits.maxAttachments = 2;

        await expect(
          service.create(asUser("user-a"), room.id, { ...input, fileIds }),
        ).rejects.toMatchObject({ code: ErrorCode.TOO_MANY_ATTACHMENTS });
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(prisma.message.create).not.toHaveBeenCalled();
        expect(prisma.messageAttachment.createMany).not.toHaveBeenCalled();
        expect(realtime.emitMessageCreated).not.toHaveBeenCalled();
      },
    );

    it.each(createPaths)("accepts %s at the limit", async (_label, room, input) => {
      const fileIds = ["file-1", "file-2"];
      stubCreate(room, fileIds);
      uploadLimits.maxAttachments = 2;

      await service.create(asUser("user-a"), room.id, { ...input, fileIds });

      expect(prisma.message.create).toHaveBeenCalled();
      expect(prisma.messageAttachment.createMany).toHaveBeenCalledWith({
        data: [
          { messageId: "msg-1", fileId: "file-1", position: 0 },
          { messageId: "msg-1", fileId: "file-2", position: 1 },
        ],
      });
    });

    it("sets no limit by default", async () => {
      const fileIds = Array.from({ length: 20 }, (_, index) => `file-${index}`);
      stubCreate(chatRoom(), fileIds);

      await service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds });

      const [[{ data }]] = prisma.messageAttachment.createMany.mock.calls as [
        [{ data: unknown[] }],
      ];
      expect(data).toHaveLength(20);
    });
  });

  it("rejects duplicate file ids before writing a message", async () => {
    stubWorkspaceRoom();

    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds: ["file-1", "file-1"] }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects a missing, foreign, or already attached file and writes no message", async () => {
    stubWorkspaceRoom();
    prisma.file.findMany.mockResolvedValueOnce([]);
    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds: ["missing"] }),
    ).rejects.toMatchObject({ code: ErrorCode.FILE_NOT_FOUND });

    prisma.file.findMany.mockResolvedValueOnce([
      { id: "file-1", uploadedById: "user-b", attachments: [] },
    ]);
    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds: ["file-1"] }),
    ).rejects.toMatchObject({ code: ErrorCode.FILE_NOT_FOUND });

    prisma.file.findMany.mockResolvedValueOnce([
      { id: "file-1", uploadedById: "user-a", attachments: [{ id: "att-1" }] },
    ]);
    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds: ["file-1"] }),
    ).rejects.toMatchObject({ code: ErrorCode.FILE_NOT_FOUND });

    expect(prisma.message.create).not.toHaveBeenCalled();
    expect(realtime.emitMessageCreated).not.toHaveBeenCalled();
  });

  it("maps a unique attach violation to FILE_NOT_FOUND and does not publish", async () => {
    stubWorkspaceRoom();
    prisma.file.findMany.mockResolvedValue([ownedFile("file-1")]);
    prisma.message.create.mockResolvedValue(messageRow());
    prisma.messageAttachment.createMany.mockRejectedValue({ code: "P2002" });

    await expect(
      service.create(asUser("user-a"), "room-chat", { body: "bak", fileIds: ["file-1"] }),
    ).rejects.toMatchObject({ code: ErrorCode.FILE_NOT_FOUND });
    expect(realtime.emitMessageCreated).not.toHaveBeenCalled();
  });

  it("stores a file-only chat, quote, and reply without mention rows", async () => {
    stubWorkspaceRoom();
    const chat = messageRow({ body: "", parentId: "parent-1" });
    prisma.file.findMany.mockResolvedValue([ownedFile("file-1")]);
    prisma.messageAttachment.createMany.mockResolvedValue({ count: 1 });
    prisma.message.create.mockResolvedValue(chat);
    prisma.message.findUniqueOrThrow.mockResolvedValue(chat);
    prisma.message.findFirst.mockResolvedValue(messageRow({ id: "parent-1" }));

    const quoted = await service.create(asUser("user-a"), "room-chat", {
      body: "",
      fileIds: ["file-1"],
      parentId: "parent-1",
    });
    expect(quoted.body).toBe("");
    expect(quoted.parentId).toBe("parent-1");
    expect(prisma.messageMention.createMany).not.toHaveBeenCalled();

    stubWorkspaceRoom(announcementRoom());
    prisma.message.findFirst.mockResolvedValue(
      messageRow({ id: "root-1", roomId: "room-announce", parentId: null }),
    );
    prisma.message.update.mockResolvedValue(messageRow({ id: "root-1", roomId: "room-announce" }));
    const replyRow = messageRow({ roomId: "room-announce", parentId: "root-1", body: "" });
    prisma.message.create.mockResolvedValue(replyRow);
    prisma.message.findUniqueOrThrow.mockResolvedValue(replyRow);

    const reply = await service.create(asUser("user-a"), "room-announce", {
      parentId: "root-1",
      body: "",
      fileIds: ["file-1"],
    });
    expect(reply.body).toBe("");
    expect(reply.parentId).toBe("root-1");
  });

  it("rejects an empty chat that has no files", async () => {
    stubWorkspaceRoom();

    await expect(service.create(asUser("user-a"), "room-chat", { body: "" })).rejects.toMatchObject(
      {
        code: ErrorCode.VALIDATION_FAILED,
      },
    );
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("clears private hiddenAt for a file-only message", async () => {
    stubPrivate({ id: "part-a" });
    const row = messageRow({ roomId: "priv-1", body: "" });
    prisma.file.findMany.mockResolvedValue([ownedFile("file-1")]);
    prisma.messageAttachment.createMany.mockResolvedValue({ count: 1 });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);
    prisma.roomParticipant.findMany.mockResolvedValue([{ userId: "user-a" }, { userId: "user-b" }]);
    prisma.roomParticipant.updateMany.mockResolvedValue({ count: 2 });

    await service.create(asUser("user-a"), "priv-1", { body: "", fileIds: ["file-1"] });

    expect(prisma.roomParticipant.updateMany).toHaveBeenCalledWith({
      where: { roomId: "priv-1" },
      data: { hiddenAt: null },
    });
    expect(realtime.emitMessageCreated).toHaveBeenCalled();
  });

  it("rejects fileIds on patch and keeps join rows", async () => {
    stubWorkspaceRoom();

    await expect(
      service.update("user-a", "msg-1", { body: "merhaba", fileIds: ["file-1"] } as never),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(prisma.message.update).not.toHaveBeenCalled();
    expect(prisma.messageAttachment.createMany).not.toHaveBeenCalled();
    expect(prisma.messageAttachment.deleteMany).not.toHaveBeenCalled();
  });

  it("lets a file-backed chat save an empty body without changing attachments", async () => {
    stubWorkspaceRoom();
    const existing = messageRow({
      body: "bak",
      attachments: [{ id: "att-1" }],
    });
    const updated = messageRow({
      body: "",
      editedAt: new Date("2026-01-04T00:00:00.000Z"),
      attachments: [
        {
          position: 0,
          file: {
            id: "file-1",
            originalName: "a.png",
            mimeType: "image/png",
            byteSize: 4,
            createdAt,
          },
        },
      ],
    });
    prisma.message.findUnique.mockResolvedValueOnce(existing);
    prisma.message.update.mockResolvedValue(updated);
    prisma.message.findUniqueOrThrow.mockResolvedValue(updated);

    const message = await service.update("user-a", "msg-1", { body: "" });

    expect(message.body).toBe("");
    expect(message.attachments).toEqual([
      {
        id: "file-1",
        originalName: "a.png",
        mimeType: "image/png",
        byteSize: 4,
        createdAt: createdAt.toISOString(),
      },
    ]);
    expect(prisma.messageAttachment.createMany).not.toHaveBeenCalled();
    expect(prisma.messageAttachment.deleteMany).not.toHaveBeenCalled();
  });

  it("requires a session for attachment content", async () => {
    const fileContent: unknown = Object.getOwnPropertyDescriptor(
      MessagesController.prototype,
      "fileContent",
    )?.value;
    if (typeof fileContent !== "function") {
      throw new Error("fileContent handler is missing");
    }
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, fileContent)).not.toBe(true);
    const guard = new SessionGuard(
      new Reflector(),
      { authenticate: jest.fn().mockRejectedValue(new Error("no session")) } as never,
      { isProduction: false } as never,
    );
    const context = {
      getHandler: () => fileContent,
      getClass: () => MessagesController,
      switchToHttp: () => ({
        getRequest: () => ({ cookies: {} }),
        getResponse: () => ({ cookie: jest.fn(), clearCookie: jest.fn() }),
      }),
    };
    await expect(guard.canActivate(context as never)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
  });

  it("uses Prisma Client query APIs for claim, list, content, and purge", () => {
    const files = [
      "message-files.service.ts",
      "messages.service.ts",
      "messages.controller.ts",
      "../files/files.service.ts",
      "../workspaces/workspaces.service.ts",
    ];
    for (const file of files) {
      const source = readFileSync(join(__dirname, "../../src/messages", file), "utf8");
      expect(source).not.toContain("$queryRaw");
      expect(source).not.toContain("$executeRaw");
    }
  });
});
