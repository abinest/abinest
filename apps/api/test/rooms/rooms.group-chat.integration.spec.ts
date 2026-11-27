import { resolve } from "node:path";

import {
  createGroupRoomSchema,
  type Directory,
  ErrorCode,
  globalSearchQuerySchema,
  messageListQuerySchema,
  renameGroupRoomSchema,
} from "@abinest/contracts";
import { config as loadEnv } from "dotenv";

import { type AppConfigService } from "../../src/config/app-config.service";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesService } from "../../src/messages/messages.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsService } from "../../src/rooms/rooms.service";
import { SearchService } from "../../src/search/search.service";
import { type StorageService } from "../../src/storage/storage.types";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

function unreadIn(directory: Directory, roomId: string): number | undefined {
  return directory.directRooms.find((room) => room.id === roomId)?.unreadCount;
}

describeDb("group chat PostgreSQL flows", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let prisma: PrismaService;
  let rooms: RoomsService;
  let messages: MessagesService;
  const storage = { deleteObjects: jest.fn().mockResolvedValue(undefined) };
  const realtime = {
    emitDirectoryChanged: jest.fn(),
    removeUserFromRoom: jest.fn(),
    emitMessageCreated: jest.fn(),
    emitMessageUpdated: jest.fn(),
    emitToUser: jest.fn(),
  };
  const userIds: string[] = [];
  let ada: string;
  let bora: string;
  let cem: string;
  let deniz: string;

  async function createUser(label: string): Promise<string> {
    const row = await prisma.user.create({
      data: {
        email: `gc-${label.toLowerCase()}-${suffix}@example.test`,
        passwordHash: "integration-test",
        name: `${label} ${suffix}`,
      },
      select: { id: true },
    });
    userIds.push(row.id);
    return row.id;
  }

  function createGroup(callerId: string, body: unknown) {
    return rooms.createGroup(callerId, createGroupRoomSchema.parse(body));
  }

  function post(authorId: string, roomId: string, body: string) {
    return messages.create({ userId: authorId, role: "USER" }, roomId, { body });
  }

  async function systemEvents(roomId: string) {
    const rows = await prisma.message.findMany({
      where: { roomId, kind: "SYSTEM" },
      orderBy: { sequence: "asc" },
      select: { systemEvent: true, authorId: true, subjectUserId: true, body: true },
    });
    return rows;
  }

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();
    const messageFiles = new MessageFilesService(prisma, storage as unknown as StorageService);
    rooms = new RoomsService(prisma, realtime as unknown as RealtimePublisher, messageFiles);
    messages = new MessagesService(
      prisma,
      realtime as unknown as RealtimePublisher,
      { messageMentioned: jest.fn().mockResolvedValue(undefined) } as never,
      messageFiles,
      { emit() {} } as never,
      new MessageCreateGuards(),
      new PluginEmbedsService(prisma, realtime as unknown as RealtimePublisher),
    );
    ada = await createUser("Ada");
    bora = await createUser("Bora");
    cem = await createUser("Cem");
    deniz = await createUser("Deniz");
  });

  afterAll(async () => {
    const participations = await prisma.roomParticipant.findMany({
      where: { userId: { in: userIds } },
      select: { roomId: true },
    });
    const roomIds = [...new Set(participations.map((row) => row.roomId))];
    const attachments = await prisma.messageAttachment.findMany({
      where: { message: { roomId: { in: roomIds } } },
      select: { fileId: true },
    });
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.file.deleteMany({
      where: {
        OR: [
          { id: { in: attachments.map((row) => row.fileId) } },
          { uploadedById: { in: userIds } },
        ],
      },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("create", () => {
    it("creates a named group with a GROUP_CREATED message and unread for the others", async () => {
      const room = await createGroup(ada, { name: "Sprint", userIds: [bora, cem] });

      expect(room.kind).toBe("GROUP");
      expect(room.name).toBe("Sprint");
      expect(room.customName).toBe("Sprint");
      expect(room.participants.map((row) => row.userId).sort()).toEqual([ada, bora, cem].sort());
      expect(await systemEvents(room.id)).toEqual([
        { systemEvent: "GROUP_CREATED", authorId: ada, subjectUserId: null, body: "" },
      ]);
      expect(unreadIn(await rooms.directory(ada), room.id)).toBe(0);
      expect(unreadIn(await rooms.directory(bora), room.id)).toBe(1);
      expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith([ada, bora, cem], room.id);
    });

    it("stores a missing or blank name as null and derives the display name", async () => {
      const unnamed = await createGroup(ada, { userIds: [bora, cem] });
      const blank = await createGroup(ada, { name: "   ", userIds: [bora, cem] });

      for (const room of [unnamed, blank]) {
        const stored = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
        expect(stored.name).toBeNull();
        expect(stored.slug.startsWith("group")).toBe(true);
        expect(room.customName).toBeNull();
        expect(room.name).toBe(`Bora ${suffix}, Cem ${suffix}`);
      }
    });

    it("accepts a large group", async () => {
      const many = await Promise.all(
        Array.from({ length: 60 }, (_, index) => createUser(`Many${index}`)),
      );

      const room = await createGroup(ada, { userIds: many });

      expect(await prisma.roomParticipant.count({ where: { roomId: room.id } })).toBe(61);
    });

    it("rejects the caller in userIds and a missing user without creating a room", async () => {
      const before = await prisma.room.count({ where: { kind: "GROUP" } });

      await expect(createGroup(ada, { userIds: [ada, bora] })).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_FAILED,
      });
      await expect(createGroup(ada, { userIds: [bora, "missing-user"] })).rejects.toMatchObject({
        code: ErrorCode.USER_NOT_FOUND,
      });
      expect(await prisma.room.count({ where: { kind: "GROUP" } })).toBe(before);
    });
  });

  describe("add", () => {
    it("lets a non-creator add someone who then sees history with one unread", async () => {
      const room = await createGroup(ada, { name: "History", userIds: [bora, cem] });
      await post(ada, room.id, "first");
      await post(bora, room.id, "second");

      const after = await rooms.addParticipant(bora, room.id, { userId: deniz });

      expect(after.participants.map((row) => row.userId)).toContain(deniz);
      expect((await systemEvents(room.id)).at(-1)).toEqual({
        systemEvent: "PARTICIPANT_ADDED",
        authorId: bora,
        subjectUserId: deniz,
        body: "",
      });
      const list = await messages.list(deniz, room.id, messageListQuerySchema.parse({ limit: 50 }));
      expect(list.data.map((row) => row.body)).toEqual(expect.arrayContaining(["first", "second"]));
      expect(unreadIn(await rooms.directory(deniz), room.id)).toBe(1);
    });

    it("rejects a duplicate add without writing a message", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const before = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });

      await expect(rooms.addParticipant(ada, room.id, { userId: cem })).rejects.toMatchObject({
        code: ErrorCode.ROOM_PARTICIPANT_EXISTS,
      });

      const after = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
      expect(after.lastMessageSequence).toBe(before.lastMessageSequence);
      expect(await systemEvents(room.id)).toHaveLength(1);
    });
  });

  describe("remove and leave", () => {
    it("lets the creator leave and keeps the group for the others", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });

      await rooms.removeParticipant(ada, room.id, ada);

      expect(await prisma.room.findUnique({ where: { id: room.id } })).not.toBeNull();
      expect((await systemEvents(room.id)).at(-1)).toEqual({
        systemEvent: "PARTICIPANT_LEFT",
        authorId: ada,
        subjectUserId: null,
        body: "",
      });
      await expect(rooms.get(ada, room.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });

    it("lets any participant remove another and keeps that user's messages", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await post(cem, room.id, "cem was here");

      await rooms.removeParticipant(bora, room.id, cem);

      expect((await systemEvents(room.id)).at(-1)).toEqual({
        systemEvent: "PARTICIPANT_REMOVED",
        authorId: bora,
        subjectUserId: cem,
        body: "",
      });
      expect(await prisma.message.count({ where: { roomId: room.id, authorId: cem } })).toBe(1);
      await expect(rooms.get(cem, room.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
      const fetched = await rooms.get(ada, room.id);
      expect(fetched.kind).toBe("GROUP");
    });

    it("returns ROOM_PARTICIPANT_NOT_FOUND for a target outside the group", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });

      await expect(rooms.removeParticipant(ada, room.id, deniz)).rejects.toMatchObject({
        code: ErrorCode.ROOM_PARTICIPANT_NOT_FOUND,
      });
    });

    it("deletes the group and purges files when the last participant leaves", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const message = await post(ada, room.id, "with file");
      const file = await prisma.file.create({
        data: {
          uploadedById: ada,
          originalName: "notes.txt",
          mimeType: "text/plain",
          byteSize: 4,
          storageKey: `gc-${suffix}-notes`,
        },
      });
      await prisma.messageAttachment.create({
        data: { messageId: message.id, fileId: file.id, position: 0 },
      });

      await rooms.removeParticipant(bora, room.id, bora);
      await rooms.removeParticipant(cem, room.id, cem);
      storage.deleteObjects.mockClear();
      await rooms.removeParticipant(ada, room.id, ada);

      expect(await prisma.room.findUnique({ where: { id: room.id } })).toBeNull();
      expect(await prisma.message.count({ where: { roomId: room.id } })).toBe(0);
      expect(await prisma.file.findUnique({ where: { id: file.id } })).toBeNull();
      expect(storage.deleteObjects).toHaveBeenCalledWith([file.storageKey]);
      expect(realtime.emitDirectoryChanged).toHaveBeenLastCalledWith([ada], room.id);
    });

    it("deletes the group once when the last two leave at the same time", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.removeParticipant(cem, room.id, cem);

      const results = await Promise.allSettled([
        rooms.removeParticipant(ada, room.id, ada),
        rooms.removeParticipant(bora, room.id, bora),
      ]);

      expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
      expect(await prisma.room.findUnique({ where: { id: room.id } })).toBeNull();
    });
  });

  describe("system messages", () => {
    async function systemMessageOf(readerId: string, roomId: string, event: string) {
      const page = await messages.list(
        readerId,
        roomId,
        messageListQuerySchema.parse({ limit: 50 }),
      );
      const found = page.data.find((row) => row.systemEvent === event);
      if (!found) {
        throw new Error(`No ${event} message`);
      }
      return found;
    }

    it("exposes kind, event, and subject in list and single reads", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.addParticipant(ada, room.id, { userId: deniz });
      await post(bora, room.id, "hello");

      const added = await systemMessageOf(bora, room.id, "PARTICIPANT_ADDED");
      expect(added).toMatchObject({ kind: "SYSTEM", author: { id: ada }, subject: { id: deniz } });
      expect(await messages.get(bora, added.id)).toMatchObject({
        kind: "SYSTEM",
        systemEvent: "PARTICIPANT_ADDED",
        subject: { id: deniz },
      });
      const page = await messages.list(bora, room.id, messageListQuerySchema.parse({ limit: 50 }));
      expect(page.data.find((row) => row.body === "hello")).toMatchObject({
        kind: "USER",
        systemEvent: null,
        subject: null,
      });
    });

    it("keeps the message with a null subject after the subject user is deleted", async () => {
      const gone = await createUser("Gone");
      const room = await createGroup(ada, { userIds: [bora, gone] });
      await rooms.removeParticipant(ada, room.id, gone);

      await prisma.user.delete({ where: { id: gone } });

      expect(await systemMessageOf(ada, room.id, "PARTICIPANT_REMOVED")).toMatchObject({
        subject: null,
      });
    });

    it("rejects a patch, including by its author, and leaves the row unchanged", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const created = await systemMessageOf(ada, room.id, "GROUP_CREATED");
      realtime.emitMessageUpdated.mockClear();

      await expect(messages.update(ada, created.id, { body: "edited" })).rejects.toMatchObject({
        code: ErrorCode.MESSAGE_NOT_FOUND,
      });

      const stored = await prisma.message.findUniqueOrThrow({ where: { id: created.id } });
      expect(stored).toMatchObject({ body: "", editedAt: null });
      expect(realtime.emitMessageUpdated).not.toHaveBeenCalled();
    });

    it("rejects quoting a system message without advancing the sequence", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const created = await systemMessageOf(bora, room.id, "GROUP_CREATED");
      const before = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });

      await expect(
        messages.create({ userId: bora, role: "USER" }, room.id, {
          body: "quoting",
          parentId: created.id,
        }),
      ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });

      const after = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
      expect(after.lastMessageSequence).toBe(before.lastMessageSequence);
      expect(await prisma.message.count({ where: { roomId: room.id } })).toBe(1);
    });
  });

  describe("global search", () => {
    function search(callerId: string, q: string) {
      const service = new SearchService(
        prisma,
        { jwtAccessSecret: "integration-search-secret" } as AppConfigService,
        new PluginEmbedsService(prisma, realtime as unknown as RealtimePublisher),
      );
      return service.search(callerId, globalSearchQuerySchema.parse({ q }));
    }

    it("does not match a rename body", async () => {
      const word = `zyxrename${suffix.replace(/[^a-z0-9]/g, "")}`;
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: word }));

      const result = await search(bora, word);

      expect(result.messages.items.filter((item) => item.roomId === room.id)).toEqual([]);
      expect(result.rooms.items.map((item) => item.id)).toContain(room.id);
    });

    it("gives an unnamed group its derived name and omits it from room results", async () => {
      const word = `qwvunnamed${suffix.replace(/[^a-z0-9]/g, "")}`;
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await post(ada, room.id, word);

      const result = await search(bora, word);

      expect(result.messages.items.find((item) => item.roomId === room.id)?.room.name).toBe(
        `Ada ${suffix}, Cem ${suffix}`,
      );
      const byParticipant = await search(bora, `Cem ${suffix}`);
      expect(byParticipant.rooms.items.map((item) => item.id)).not.toContain(room.id);
    });
  });

  describe("rename", () => {
    it("sets, keeps, and clears the name with one message per change", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const firstSlug = (await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).slug;

      const named = await rooms.renameGroup(
        bora,
        room.id,
        renameGroupRoomSchema.parse({ name: "Release" }),
      );
      expect(named.name).toBe("Release");
      expect(named.customName).toBe("Release");
      const renamedSlug = (await prisma.room.findUniqueOrThrow({ where: { id: room.id } })).slug;
      expect(renamedSlug).not.toBe(firstSlug);
      expect(renamedSlug.startsWith("release")).toBe(true);

      await rooms.renameGroup(cem, room.id, renameGroupRoomSchema.parse({ name: " Release " }));

      const cleared = await rooms.renameGroup(
        ada,
        room.id,
        renameGroupRoomSchema.parse({ name: null }),
      );
      expect(cleared.customName).toBeNull();
      expect(cleared.name).toBe(`Bora ${suffix}, Cem ${suffix}`);

      expect(
        (await systemEvents(room.id)).filter((row) => row.systemEvent === "GROUP_RENAMED"),
      ).toEqual([
        { systemEvent: "GROUP_RENAMED", authorId: bora, subjectUserId: null, body: "Release" },
        { systemEvent: "GROUP_RENAMED", authorId: ada, subjectUserId: null, body: "" },
      ]);
    });

    it("rejects renaming a private room", async () => {
      const opened = await rooms.openPrivate(ada, bora);

      await expect(
        rooms.renameGroup(ada, opened.id, renameGroupRoomSchema.parse({ name: "Nope" })),
      ).rejects.toMatchObject({ code: ErrorCode.ROOM_KIND_INVALID });
    });

    it("rejects extra fields in the body", () => {
      expect(renameGroupRoomSchema.safeParse({ name: "Release", slug: "x" }).success).toBe(false);
      expect(renameGroupRoomSchema.safeParse({ name: "Release", kind: "GROUP" }).success).toBe(
        false,
      );
    });
  });
});
