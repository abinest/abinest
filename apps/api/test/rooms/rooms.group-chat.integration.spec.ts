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

import { type CallsService } from "../../src/calls/calls.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { MentionNotifier } from "../../src/messages/mention-notifier";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesService } from "../../src/messages/messages.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PluginCommandSearchController } from "../../src/plugins/plugin-command-search.controller";
import { PluginGatewayController } from "../../src/plugins/plugin-gateway.controller";
import { PluginRouteAccess } from "../../src/plugins/plugin-route-access";
import { PrismaService } from "../../src/prisma/prisma.service";
import { PluginChannelAccess } from "../../src/realtime/plugin-channel-access";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsGateway } from "../../src/realtime/rooms.gateway";
import { RoomsService } from "../../src/rooms/rooms.service";
import { SearchService } from "../../src/search/search.service";
import { type StorageService } from "../../src/storage/storage.types";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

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
  const storage = {
    deleteObjects: jest.fn().mockResolvedValue(undefined),
    getObject: jest.fn(),
  };
  const notify = jest.fn();
  let files: MessageFilesService;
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

  function participantRow(roomId: string, userId: string) {
    return prisma.roomParticipant.findUniqueOrThrow({
      where: { roomId_userId: { roomId, userId } },
    });
  }

  async function attach(ownerId: string, messageId: string, label: string) {
    const file = await prisma.file.create({
      data: {
        uploadedById: ownerId,
        originalName: `${label}.txt`,
        mimeType: "text/plain",
        byteSize: 4,
        storageKey: `gc-${suffix}-${label}-${messageId}`,
      },
    });
    await prisma.messageAttachment.create({ data: { messageId, fileId: file.id, position: 0 } });
    return file;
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
    const messageFiles = new MessageFilesService(
      prisma,
      storage as unknown as StorageService,
      fakeFilesSettings(),
    );
    files = messageFiles;
    rooms = new RoomsService(prisma, realtime as unknown as RealtimePublisher, messageFiles, {
      lockRoomCall: () => Promise.resolve(),
      leaveGroupCall: () => Promise.resolve(null),
      publishGroupDeparture: () => Promise.resolve(),
    } as unknown as CallsService);
    messages = new MessagesService(
      prisma,
      realtime as unknown as RealtimePublisher,
      new MentionNotifier({ notify } as never, prisma),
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
    storage.deleteObjects.mockResolvedValue(undefined);
    storage.getObject.mockResolvedValue({ body: Buffer.from("test") });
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

      expect((await systemEvents(room.id)).at(-1)).toEqual({
        systemEvent: "PARTICIPANT_LEFT",
        authorId: ada,
        subjectUserId: null,
        body: "",
      });
      const left = await participantRow(room.id, ada);
      expect(left.leftAt).not.toBeNull();
      expect(left).toMatchObject({ leftSequence: 2, lastReadSequence: 2, hiddenAt: null });
      expect((await rooms.get(bora, room.id)).participants.map((row) => row.userId).sort()).toEqual(
        [bora, cem].sort(),
      );
    });

    it("keeps history for a removed participant and captures the unnamed name", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await post(cem, room.id, "cem was here");

      await rooms.removeParticipant(ada, room.id, bora);

      expect((await systemEvents(room.id)).at(-1)).toEqual({
        systemEvent: "PARTICIPANT_REMOVED",
        authorId: ada,
        subjectUserId: bora,
        body: "",
      });
      expect(await participantRow(room.id, bora)).toMatchObject({
        leftSequence: 3,
        nameAtLeave: `Ada ${suffix}, Cem ${suffix}`,
      });
      expect((await rooms.get(ada, room.id)).name).toBe(`Cem ${suffix}`);
    });

    it("returns ROOM_PARTICIPANT_NOT_FOUND for an outsider or a departed target", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.removeParticipant(ada, room.id, cem);

      for (const target of [deniz, cem]) {
        await expect(rooms.removeParticipant(ada, room.id, target)).rejects.toMatchObject({
          code: ErrorCode.ROOM_PARTICIPANT_NOT_FOUND,
        });
      }
    });

    it("revives the row on re-add and shows the messages posted meanwhile", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.removeParticipant(bora, room.id, bora);
      await rooms.markHidden(bora, room.id, { hidden: true });
      await rooms.mute(bora, room.id, { muted: true });
      await post(ada, room.id, "while away");

      await rooms.addParticipant(cem, room.id, { userId: bora });

      expect(await prisma.roomParticipant.count({ where: { roomId: room.id, userId: bora } })).toBe(
        1,
      );
      expect(await participantRow(room.id, bora)).toMatchObject({
        leftAt: null,
        leftSequence: null,
        nameAtLeave: null,
        hiddenAt: null,
        mutedAt: null,
      });
      const page = await messages.list(bora, room.id, messageListQuerySchema.parse({ limit: 50 }));
      expect(page.data.map((row) => row.body)).toContain("while away");
      expect(unreadIn(await rooms.directory(bora), room.id)).toBe(1);
    });

    it("keeps the room, messages, and files when the last participant leaves", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const file = await attach(ada, (await post(ada, room.id, "with file")).id, "last");
      storage.deleteObjects.mockClear();

      for (const userId of [bora, cem, ada]) {
        await rooms.removeParticipant(userId, room.id, userId);
      }

      expect(await prisma.room.findUnique({ where: { id: room.id } })).not.toBeNull();
      expect(await prisma.file.findUnique({ where: { id: file.id } })).not.toBeNull();
      expect(storage.deleteObjects).not.toHaveBeenCalled();
      expect((await systemEvents(room.id)).at(-1)).toMatchObject({
        systemEvent: "PARTICIPANT_LEFT",
        authorId: ada,
      });
    });

    it("gives two concurrent last leaves distinct cutoffs", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      await rooms.removeParticipant(cem, room.id, cem);

      const results = await Promise.allSettled([
        rooms.removeParticipant(ada, room.id, ada),
        rooms.removeParticipant(bora, room.id, bora),
      ]);

      expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
      const cutoffs = [
        (await participantRow(room.id, ada)).leftSequence,
        (await participantRow(room.id, bora)).leftSequence,
      ];
      expect(new Set(cutoffs).size).toBe(2);
    });
  });

  describe("departed participant reads", () => {
    async function departedGroup() {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const before = await post(ada, room.id, "before leaving");
      const earlierFile = await attach(ada, before.id, "earlier");
      await rooms.removeParticipant(bora, room.id, bora);
      const after = await post(ada, room.id, "after leaving");
      const laterFile = await attach(ada, after.id, "later");
      return { room, before, after, earlierFile, laterFile };
    }

    it("lists and reads only up to the departure", async () => {
      const { room, before, after } = await departedGroup();

      const page = await messages.list(bora, room.id, messageListQuerySchema.parse({ limit: 50 }));

      expect(page.data[0]).toMatchObject({ systemEvent: "PARTICIPANT_LEFT", author: { id: bora } });
      expect(page.data.map((row) => row.body)).toContain("before leaving");
      expect(page.data.map((row) => row.body)).not.toContain("after leaving");
      expect((await messages.get(bora, before.id)).body).toBe("before leaving");
      await expect(messages.get(bora, after.id)).rejects.toMatchObject({
        code: ErrorCode.MESSAGE_NOT_FOUND,
      });
    });

    it("streams earlier attachments only", async () => {
      const { before, after, earlierFile, laterFile } = await departedGroup();

      await expect(files.openContent(bora, before.id, earlierFile.id)).resolves.toMatchObject({
        byteSize: 4,
      });
      await expect(files.openContent(bora, after.id, laterFile.id)).rejects.toMatchObject({
        code: ErrorCode.FILE_NOT_FOUND,
      });
    });

    it("keeps the view frozen through a later rename, add, and message", async () => {
      const { room } = await departedGroup();
      const cutoff = (await participantRow(room.id, bora)).leftSequence;
      await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: "Secret" }));
      await rooms.addParticipant(ada, room.id, { userId: deniz });

      const frozen = await rooms.get(bora, room.id);

      expect(frozen).toMatchObject({
        name: `Ada ${suffix}, Cem ${suffix}`,
        customName: null,
        slug: "group",
        participants: [],
        unreadCount: 0,
        lastReadSequence: cutoff,
        lastMessageSequence: cutoff,
      });
      expect(frozen.leftAt).not.toBeNull();
      expect(frozen.updatedAt).toBe(frozen.leftAt);
      const item = (await rooms.directory(bora)).directRooms.find((row) => row.id === room.id);
      expect(item).toMatchObject({ name: frozen.name, participants: [], unreadCount: 0 });
      expect((await rooms.get(ada, room.id)).leftAt).toBeNull();
    });

    it("treats mark read as a no-op and still allows mute", async () => {
      const { room } = await departedGroup();
      const stored = await participantRow(room.id, bora);

      await rooms.markRead(bora, room.id, { throughSequence: 999 });
      expect(await participantRow(room.id, bora)).toEqual(stored);

      expect((await rooms.mute(bora, room.id, { muted: true })).mutedAt).not.toBeNull();
    });

    it("keeps answering ROOM_NOT_FOUND to a person without a row", async () => {
      const { room } = await departedGroup();

      await expect(rooms.get(deniz, room.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });
  });

  describe("departed participant is outside the group", () => {
    async function leftByBora() {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const own = await post(bora, room.id, "my earlier message");
      await rooms.removeParticipant(bora, room.id, bora);
      jest.clearAllMocks();
      return { room, own };
    }

    it("rejects every write with ROOM_LEFT and changes nothing", async () => {
      const { room, own } = await leftByBora();
      const before = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
      const writes = [
        () => post(bora, room.id, "again"),
        () => messages.update(bora, own.id, { body: "edited" }),
        () => rooms.renameGroup(bora, room.id, renameGroupRoomSchema.parse({ name: "Mine" })),
        () => rooms.addParticipant(bora, room.id, { userId: deniz }),
        () => rooms.removeParticipant(bora, room.id, cem),
        () => rooms.removeParticipant(bora, room.id, bora),
      ];

      for (const write of writes) {
        await expect(write()).rejects.toMatchObject({ code: ErrorCode.ROOM_LEFT });
      }

      const after = await prisma.room.findUniqueOrThrow({ where: { id: room.id } });
      expect(after).toMatchObject({
        name: before.name,
        lastMessageSequence: before.lastMessageSequence,
      });
      expect((await prisma.message.findUniqueOrThrow({ where: { id: own.id } })).body).toBe(
        "my earlier message",
      );
    });

    it("gets no directory, unread, or notification from later activity", async () => {
      const { room } = await leftByBora();

      await post(ada, room.id, "hello <mention:everyone>");
      await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: "Later" }));

      for (const call of realtime.emitDirectoryChanged.mock.calls) {
        expect(call[0]).not.toContain(bora);
      }
      expect(realtime.emitToUser.mock.calls.map((call) => call[0])).not.toContain(bora);
      expect(notify.mock.calls.map(([input]) => (input as { userId: string }).userId)).toEqual([
        cem,
      ]);
    });

    it("cannot be mentioned", async () => {
      const { room } = await leftByBora();

      await expect(post(ada, room.id, `<mention:${bora}>`)).rejects.toMatchObject({
        code: ErrorCode.MENTION_INVALID,
      });
      const candidates = await rooms.listMentionCandidates(ada, room.id, {});
      expect(candidates.users.map((user) => user.id)).toEqual([cem]);
    });

    it("is answered not-found by candidates, plugin routes, and subscribe", async () => {
      const { room } = await leftByBora();
      const notFound = { code: ErrorCode.ROOM_NOT_FOUND };

      await expect(rooms.listMentionCandidates(bora, room.id, {})).rejects.toMatchObject(notFound);

      const commands = new PluginCommandSearchController(prisma, { list: () => [] } as never);
      await expect(commands.search({ userId: bora } as never, room.id, {})).rejects.toMatchObject(
        notFound,
      );

      const access = new PluginRouteAccess(prisma, {} as never);
      await expect(
        access.resolve({ scope: "room", method: "GET" } as never, { userId: bora } as never, {
          method: "GET",
          query: { roomId: room.id },
          body: undefined,
        }),
      ).rejects.toMatchObject(notFound);

      const gateway = new RoomsGateway(
        {} as never,
        prisma,
        new RealtimePublisher(),
        {} as never,
        {} as never,
        new PluginChannelAccess(),
      );
      const client = { data: { userId: bora }, join: jest.fn(), leave: jest.fn() };
      await expect(gateway.subscribe(client as never, { roomId: room.id })).resolves.toEqual({
        roomId: room.id,
        code: "ROOM_NOT_FOUND",
      });
      expect(client.join).not.toHaveBeenCalled();
    });
  });

  describe("plugin cards after leaving", () => {
    const pluginId = `gc-cards-${suffix}`.slice(0, 64);
    const handle = jest.fn();

    function embeds() {
      return new PluginEmbedsService(prisma, realtime as unknown as RealtimePublisher);
    }

    function card(roomId: string, ref: string) {
      return embeds().create(pluginId, { roomId, kind: "poll", ref });
    }

    function call(userId: string, method: "GET" | "POST", scope: "embed" | "room", target: string) {
      const field = scope === "embed" ? { embedId: target } : { roomId: target };
      const gateway = new PluginGatewayController(
        {
          lookup: () => ({ pluginId, method, path: "/x", auth: "session", scope, handle }),
        } as never,
        {
          authenticate: () =>
            Promise.resolve({ userId, email: "card@example.test", role: "USER", sessionId: "s" }),
        } as never,
        new PluginRouteAccess(prisma, embeds()),
      );
      return gateway.dispatch(pluginId, "x", {
        method,
        cookies: {},
        query: method === "GET" ? field : {},
        body: method === "GET" ? undefined : field,
      } as never);
    }

    async function leftWithCards() {
      const room = await createGroup(ada, { userIds: [bora, cem] });
      const ref = () => Math.random().toString(36).slice(2, 10);
      const retained = await card(room.id, ref());
      const quotedInCode = await card(room.id, ref());
      const namedInGroup = await card(room.id, ref());
      const postedLater = await card(room.id, ref());
      await post(ada, room.id, `Lunch? <plugin:${retained.id}>`);
      await post(ada, room.id, `\`<plugin:${quotedInCode.id}>\``);
      await rooms.renameGroup(
        ada,
        room.id,
        renameGroupRoomSchema.parse({ name: `<plugin:${namedInGroup.id}>` }),
      );
      await rooms.removeParticipant(bora, room.id, bora);
      await post(ada, room.id, `Dinner? <plugin:${postedLater.id}>`);
      return { room, retained, quotedInCode, namedInGroup, postedLater };
    }

    beforeEach(() => {
      handle.mockResolvedValue({ votes: 3 });
    });

    afterAll(async () => {
      await prisma.pluginEmbed.deleteMany({ where: { pluginId } });
    });

    it("loads a retained card with the plugin's current data", async () => {
      const { room, retained } = await leftWithCards();

      await expect(call(bora, "GET", "embed", retained.id)).resolves.toEqual({ votes: 3 });

      expect(handle).toHaveBeenCalledWith(
        expect.objectContaining({
          room: { id: room.id, kind: "GROUP", archived: false, projectId: null, plugin: null },
          embed: expect.objectContaining({ id: retained.id }) as unknown,
        }),
      );
    });

    it("hides cards that no retained message shows", async () => {
      const cards = await leftWithCards();

      for (const hidden of [cards.postedLater, cards.quotedInCode, cards.namedInGroup]) {
        for (const method of ["GET", "POST"] as const) {
          await expect(call(bora, method, "embed", hidden.id)).rejects.toMatchObject({
            code: ErrorCode.ROOM_NOT_FOUND,
          });
        }
      }
      expect(handle).not.toHaveBeenCalled();
    });

    it("rejects a vote on a retained card without running the handler", async () => {
      const { retained } = await leftWithCards();

      await expect(call(bora, "POST", "embed", retained.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_LEFT,
      });
      expect(handle).not.toHaveBeenCalled();
    });

    it("keeps room routes closed", async () => {
      const { room } = await leftWithCards();

      await expect(call(bora, "GET", "room", room.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
      expect(handle).not.toHaveBeenCalled();
    });

    it("leaves active participants and outsiders as they were", async () => {
      const { retained, postedLater } = await leftWithCards();

      for (const target of [retained.id, postedLater.id]) {
        for (const method of ["GET", "POST"] as const) {
          await expect(call(cem, method, "embed", target)).resolves.toEqual({ votes: 3 });
        }
      }
      await expect(call(deniz, "GET", "embed", retained.id)).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_FOUND,
      });
    });
  });

  describe("archive and hidden rooms", () => {
    function ids(directory: Directory): string[] {
      return directory.directRooms.map((room) => room.id);
    }

    it("lets only a departed participant archive, and restore", async () => {
      const room = await createGroup(ada, { userIds: [bora, cem] });

      await expect(rooms.markHidden(bora, room.id, { hidden: true })).rejects.toMatchObject({
        code: ErrorCode.ROOM_NOT_LEFT,
      });
      await expect(rooms.markHidden(bora, room.id, { hidden: false })).resolves.toMatchObject({
        hiddenAt: null,
      });

      await rooms.removeParticipant(bora, room.id, bora);
      expect((await rooms.markHidden(bora, room.id, { hidden: true })).hiddenAt).not.toBeNull();
      expect(ids(await rooms.directory(bora))).not.toContain(room.id);
      expect(ids(await rooms.directory(bora, { includeHidden: true }))).toContain(room.id);
      expect(ids(await rooms.directory(ada))).toContain(room.id);

      expect((await rooms.markHidden(bora, room.id, { hidden: false })).hiddenAt).toBeNull();
      expect(ids(await rooms.directory(bora))).toContain(room.id);
    });

    it("never lists a hidden private room", async () => {
      const [first, second] = await Promise.all([createUser("Quiet"), createUser("Peer")]);
      const opened = await rooms.openPrivate(first, second);

      expect(ids(await rooms.directory(first))).toContain(opened.id);
      for (const includeHidden of [false, true]) {
        expect(ids(await rooms.directory(second, { includeHidden }))).not.toContain(opened.id);
      }
    });

    it("orders a left group by the time of leaving", async () => {
      const viewer = await createUser("Viewer");
      const older = await createGroup(ada, { name: "Older", userIds: [viewer, cem] });
      await rooms.removeParticipant(viewer, older.id, viewer);
      const newer = await createGroup(ada, { name: "Newer", userIds: [viewer, cem] });

      await post(ada, older.id, "activity after viewer left");

      expect(ids(await rooms.directory(viewer))).toEqual([newer.id, older.id]);
    });
  });

  describe("search after leaving", () => {
    function search(callerId: string, q: string) {
      const service = new SearchService(
        prisma,
        { jwtAccessSecret: "integration-search-secret" } as AppConfigService,
        new PluginEmbedsService(prisma, realtime as unknown as RealtimePublisher),
      );
      return service.search(callerId, globalSearchQuerySchema.parse({ q }));
    }

    const word = (label: string) => `${label}${suffix.replace(/[^a-z0-9]/g, "")}`;

    it("finds only earlier messages and files, under the retained name", async () => {
      const room = await createGroup(ada, { name: "Retained", userIds: [bora, cem] });
      const earlier = await post(ada, room.id, word("zqearlier"));
      await attach(ada, earlier.id, word("zqoldfile"));
      await rooms.removeParticipant(bora, room.id, bora);
      const later = await post(ada, room.id, word("vwxlater"));
      await attach(ada, later.id, word("vwxnewfile"));
      await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: "Changed" }));

      const inRoom = <T extends { room: { id: string } }>(items: T[]) =>
        items.filter((item) => item.room.id === room.id);

      expect(inRoom((await search(bora, word("zqearlier"))).messages.items)).toEqual([
        expect.objectContaining({ room: { id: room.id, name: "Retained", kind: "GROUP" } }),
      ]);
      expect(inRoom((await search(bora, word("zqoldfile"))).files.items)).toEqual([
        expect.objectContaining({ room: { id: room.id, name: "Retained", kind: "GROUP" } }),
      ]);
      const laterResult = await search(bora, word("vwxlater"));
      expect(laterResult.messages.items.map((item) => item.id)).not.toContain(later.id);
      const laterFiles = await search(bora, word("vwxnewfile"));
      expect(laterFiles.files.items.map((item) => item.messageId)).not.toContain(later.id);
      expect((await search(ada, word("vwxlater"))).messages.items.map((item) => item.id)).toContain(
        later.id,
      );
    });

    it("matches a left group by its retained name only", async () => {
      const oldName = word("kjholdname");
      const newName = word("pmnnewname");
      const room = await createGroup(ada, { name: oldName, userIds: [bora, cem] });
      await rooms.removeParticipant(bora, room.id, bora);
      await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: newName }));

      const byOld = await search(bora, oldName);
      expect(byOld.rooms.items.find((item) => item.id === room.id)?.name).toBe(oldName);
      const byNew = await search(bora, newName);
      expect(byNew.rooms.items.find((item) => item.id === room.id)?.name).not.toBe(newName);
      expect((await search(ada, newName)).rooms.items.map((item) => item.id)).toContain(room.id);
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
