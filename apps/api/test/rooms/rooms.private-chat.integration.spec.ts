import { resolve } from "node:path";

import { type Directory, type DirectoryPrivateRoom } from "@abinest/contracts";
import { config as loadEnv } from "dotenv";

import { type CallsService } from "../../src/calls/calls.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesService } from "../../src/messages/messages.service";
import { PeopleService } from "../../src/people/people.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsService } from "../../src/rooms/rooms.service";
import { type StorageService } from "../../src/storage/storage.types";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

function privateRoomsOf(directory: Directory): DirectoryPrivateRoom[] {
  return directory.directRooms.filter(
    (room): room is DirectoryPrivateRoom => room.kind === "PRIVATE",
  );
}

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

describeDb("private chat PostgreSQL flows", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emails = {
    a: `pc-it-a-${suffix}@example.test`,
    b: `pc-it-b-${suffix}@example.test`,
    c: `pc-it-c-${suffix}@example.test`,
  };

  let prisma: PrismaService;
  let rooms: RoomsService;
  let messages: MessagesService;
  let realtime: {
    emitDirectoryChanged: jest.Mock;
    emitMessageCreated: jest.Mock;
    emitMessageUpdated: jest.Mock;
    emitToUser: jest.Mock;
  };
  let userA: { id: string };
  let userB: { id: string };
  let userC: { id: string };

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();

    realtime = {
      emitDirectoryChanged: jest.fn(),
      emitMessageCreated: jest.fn(),
      emitMessageUpdated: jest.fn(),
      emitToUser: jest.fn(),
    };
    rooms = new RoomsService(
      prisma,
      realtime as unknown as RealtimePublisher,
      new MessageFilesService(prisma, {} as StorageService, fakeFilesSettings()),
      {} as CallsService,
    );
    messages = new MessagesService(
      prisma,
      realtime as unknown as RealtimePublisher,
      {
        messageMentioned: jest.fn().mockResolvedValue(undefined),
      } as never,
      new MessageFilesService(prisma, {} as StorageService, fakeFilesSettings()),
      { emit() {} } as never,
      new MessageCreateGuards(),
      new PluginEmbedsService(prisma, realtime as unknown as RealtimePublisher),
    );

    [userA, userB, userC] = await Promise.all([
      prisma.user.create({
        data: {
          email: emails.a,
          passwordHash: "integration-test",
          name: `Ada ${suffix}`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          email: emails.b,
          passwordHash: "integration-test",
          name: `Bob ${suffix}`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          email: emails.c,
          passwordHash: "integration-test",
          name: `Cara ${suffix}`,
        },
        select: { id: true },
      }),
    ]);
  });

  afterAll(async () => {
    const ids = [userA.id, userB.id, userC.id];
    const memberships = await prisma.roomParticipant.findMany({
      where: { userId: { in: ids } },
      select: { roomId: true },
    });
    const roomIds = [...new Set(memberships.map((row) => row.roomId))];
    if (roomIds.length > 0) {
      await prisma.messageMention.deleteMany({
        where: { message: { roomId: { in: roomIds } } },
      });
      await prisma.message.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.roomParticipant.deleteMany({ where: { roomId: { in: roomIds } } });
      await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    }
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates one room when A→B and B→A open concurrently", async () => {
    const [fromA, fromB] = await Promise.all([
      rooms.openPrivate(userA.id, userB.id),
      rooms.openPrivate(userB.id, userA.id),
    ]);

    expect(fromA.id).toBe(fromB.id);
    expect(fromA.kind).toBe("PRIVATE");
    expect(fromA.participants).toHaveLength(2);

    const roomsForPair = await prisma.room.findMany({
      where: {
        kind: "PRIVATE",
        AND: [
          { participants: { some: { userId: userA.id } } },
          { participants: { some: { userId: userB.id } } },
        ],
      },
      include: { participants: true },
    });
    const exact = roomsForPair.filter((room) => room.participants.length === 2);
    expect(exact).toHaveLength(1);
  });

  it("runs people search → open → initiator-only empty room → first message → peer visibility", async () => {
    const searchBefore = await new PeopleService(prisma).search(userA.id, {
      search: `Cara ${suffix}`,
    });
    expect(searchBefore.data.some((person) => person.id === userC.id)).toBe(true);

    const opened = await rooms.openPrivate(userA.id, userC.id);
    expect(opened.kind).toBe("PRIVATE");
    expect(opened.hiddenAt).toBeNull();

    const participantsAfterOpen = await prisma.roomParticipant.findMany({
      where: { roomId: opened.id },
      select: { userId: true, hiddenAt: true },
    });
    const aRow = participantsAfterOpen.find((row) => row.userId === userA.id);
    const cRow = participantsAfterOpen.find((row) => row.userId === userC.id);
    expect(aRow?.hiddenAt).toBeNull();
    expect(cRow?.hiddenAt).not.toBeNull();

    const directoryA = await rooms.directory(userA.id);
    const directoryC = await rooms.directory(userC.id);
    expect(
      privateRoomsOf(directoryA).some((room) => room.id === opened.id && room.hiddenAt === null),
    ).toBe(true);
    expect(privateRoomsOf(directoryC).some((room) => room.id === opened.id)).toBe(false);
    const withHidden = await rooms.directory(userC.id, { includeHidden: true });
    expect(privateRoomsOf(withHidden).some((room) => room.id === opened.id)).toBe(false);
    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith([userA.id], opened.id);

    realtime.emitDirectoryChanged.mockClear();
    realtime.emitMessageCreated.mockClear();

    const message = await messages.create({ userId: userA.id, role: "USER" }, opened.id, {
      body: "selam cara",
    });
    expect(message.body).toBe("selam cara");

    const participantsAfterMessage = await prisma.roomParticipant.findMany({
      where: { roomId: opened.id },
      select: { userId: true, hiddenAt: true, lastReadSequence: true },
    });
    expect(participantsAfterMessage.every((row) => row.hiddenAt === null)).toBe(true);
    expect(participantsAfterMessage.every((row) => row.lastReadSequence === 0)).toBe(true);

    expect(realtime.emitDirectoryChanged).toHaveBeenCalledWith(
      expect.arrayContaining([userA.id, userC.id]),
      opened.id,
    );
    expect(realtime.emitMessageCreated).toHaveBeenCalled();
    expect(realtime.emitDirectoryChanged.mock.invocationCallOrder[0]).toBeLessThan(
      realtime.emitMessageCreated.mock.invocationCallOrder[0],
    );

    const directoryCAfter = await rooms.directory(userC.id);
    expect(
      privateRoomsOf(directoryCAfter).some(
        (room) => room.id === opened.id && room.hiddenAt === null,
      ),
    ).toBe(true);

    const reply = await messages.create({ userId: userC.id, role: "USER" }, opened.id, {
      body: "selam ada",
    });
    expect(reply.body).toBe("selam ada");
    expect(reply.sequence).toBeGreaterThan(message.sequence);
  });
});
