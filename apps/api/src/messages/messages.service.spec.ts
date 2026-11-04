import {
  createAnnouncementReplySchema,
  createAnnouncementRootSchema,
  createChatMessageSchema,
  createMessageSchema,
  ErrorCode,
  type MessageListQuery,
  updateChatMessageSchema,
} from "@app/contracts";

import { type PrismaService } from "../prisma/prisma.service";

import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

jest.mock("./mention-notifier", () => ({
  MentionNotifier: class MentionNotifier {},
}));

const createdAt = new Date("2026-01-02T00:00:00.000Z");
const updatedAt = new Date("2026-01-03T00:00:00.000Z");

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
});

describe("MessagesService", () => {
  const prisma = {
    room: { findUnique: jest.fn(), update: jest.fn() },
    membership: { findUnique: jest.fn() },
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
    $transaction: jest.fn(),
  };

  const realtime = {
    emitToUser: jest.fn(),
    emitMessageCreated: jest.fn(),
    emitMessageUpdated: jest.fn(),
    emitDirectoryChanged: jest.fn(),
  };
  const mentionNotifier = { messageMentioned: jest.fn().mockResolvedValue(undefined) };
  const service = new MessagesService(
    prisma as unknown as PrismaService,
    realtime as never,
    mentionNotifier as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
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

  function stubPrivate(participant: { id: string; role: "OWNER" | "MEMBER" } | null) {
    prisma.room.findUnique.mockResolvedValue(privateRoom());
    prisma.roomParticipant.findUnique.mockResolvedValue(
      participant
        ? {
            id: participant.id,
            role: participant.role,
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

    const message = await service.create("user-a", "room-chat", { body: "merhaba" });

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

  it("rejects a title on a chat room", async () => {
    stubWorkspaceRoom();

    await expect(
      service.create("user-a", "room-chat", { title: "Ogle yemegi", body: "gel" }),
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

    const message = await service.create("user-a", "room-chat", {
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

    const message = await service.create("user-a", "room-chat", {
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

    const message = await service.create("user-a", "room-chat", {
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
      service.create("user-a", "room-chat", { parentId: "missing", body: "yanit" }),
    ).rejects.toMatchObject({ code: ErrorCode.MESSAGE_NOT_FOUND });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects a chat quote parent from another room", async () => {
    stubWorkspaceRoom();
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(
      service.create("user-a", "room-chat", { parentId: "other-room-msg", body: "yanit" }),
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

    const message = await service.create("user-a", "room-chat", {
      parentId: "parent-long",
      body: "ok",
    });

    expect(message.replyTo?.bodyPreview).toBe(`${"a".repeat(80)}…`);
  });

  it("rejects a chat post in an archived room", async () => {
    stubWorkspaceRoom(chatRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(service.create("user-a", "room-chat", { body: "merhaba" })).rejects.toMatchObject({
      code: ErrorCode.ROOM_ARCHIVED,
    });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects an announcement root in an archived room", async () => {
    stubWorkspaceRoom(announcementRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(
      service.create("user-a", "room-announce", { title: "Ogle yemegi" }),
    ).rejects.toMatchObject({ code: ErrorCode.ROOM_ARCHIVED });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("rejects an announcement reply in an archived room", async () => {
    stubWorkspaceRoom(announcementRoom({ archivedAt: new Date("2026-01-04T00:00:00.000Z") }));

    await expect(
      service.create("user-a", "room-announce", { parentId: "root-1", body: "yanit" }),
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

    const message = await service.create("user-a", "room-announce", {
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

    await service.create("user-a", "room-announce", { title: "Ogle yemegi" });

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

    const message = await service.create("user-a", "room-announce", {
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
      service.create("user-a", "room-announce", { parentId: "reply-1", body: "nested" }),
    ).rejects.toMatchObject({ code: ErrorCode.MESSAGE_NOT_FOUND });
    expect(prisma.message.create).not.toHaveBeenCalled();
  });

  it("lets a private participant post a chat message", async () => {
    stubPrivate({ id: "part-a", role: "MEMBER" });
    const row = messageRow({ roomId: "priv-1", body: "selam" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);
    prisma.roomParticipant.findMany.mockResolvedValue([{ userId: "user-a" }, { userId: "user-b" }]);
    prisma.roomParticipant.updateMany.mockResolvedValue({ count: 2 });

    const message = await service.create("user-a", "priv-1", { body: "selam" });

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

    await expect(service.create("user-c", "priv-1", { body: "selam" })).rejects.toMatchObject({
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
    const row = messageRow({ roomId: "group-1", body: "selam" });
    prisma.message.create.mockResolvedValue(row);
    prisma.message.findUniqueOrThrow.mockResolvedValue(row);

    await service.create("user-a", "group-1", { body: "selam" });

    expect(prisma.roomParticipant.updateMany).not.toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged).not.toHaveBeenCalled();
  });

  it("keeps private hidden state when message create fails", async () => {
    stubPrivate({ id: "part-a", role: "MEMBER" });
    prisma.message.create.mockRejectedValue(new Error("write failed"));

    await expect(service.create("user-a", "priv-1", { body: "selam" })).rejects.toThrow(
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
      body: "@<user:bob>",
      mentions: [{ kind: "USER", userId: "bob" }],
    });
    const updated = messageRow({
      body: "@<user:bob> @<user:carol>",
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
      body: "@<user:bob> @<user:carol>",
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
      body: "@<user:bob>",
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
});
