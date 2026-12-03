import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { resolve } from "node:path";

import { createGroupRoomSchema, renameGroupRoomSchema } from "@abinest/contracts";
import { config as loadEnv } from "dotenv";
import { Server } from "socket.io";

import { type CallsService } from "../../src/calls/calls.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesService } from "../../src/messages/messages.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsService } from "../../src/rooms/rooms.service";
import { type StorageService } from "../../src/storage/storage.types";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

interface RealtimeEvent {
  type: string;
  roomId?: string;
  message?: { body: string; systemEvent: string | null };
}

/** Minimal Socket.IO v4 client over WebSocket; the API has no socket.io-client dependency. */
async function connectClient(port: number, userId: string) {
  const socket = new WebSocket(
    `ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket&userId=${userId}`,
  );
  const events: RealtimeEvent[] = [];
  const barriers = new Map<string, () => void>();
  await new Promise<void>((resolveConnected, reject) => {
    socket.addEventListener("error", () => reject(new Error("socket failed")));
    socket.addEventListener("message", ({ data }) => {
      const packet = String(data);
      if (packet.startsWith("0")) {
        socket.send("40/rooms,");
      } else if (packet === "2") {
        socket.send("3");
      } else if (packet.startsWith("40/rooms,")) {
        resolveConnected();
      } else if (packet.startsWith("42/rooms,")) {
        const [name, payload] = JSON.parse(packet.slice("42/rooms,".length)) as [string, unknown];
        if (name === "barrier") {
          barriers.get(payload as string)?.();
        } else {
          events.push(payload as RealtimeEvent);
        }
      }
    });
  });
  return { socket, events, barriers };
}

describeDb("group chat realtime delivery", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  let prisma: PrismaService;
  let rooms: RoomsService;
  let messages: MessagesService;
  let io: Server;
  let port: number;
  const publisher = new RealtimePublisher();
  const userIds: string[] = [];
  const clients: Awaited<ReturnType<typeof connectClient>>[] = [];
  let ada: string;
  let bora: string;
  let cem: string;
  let directorySpy: jest.SpyInstance;
  let createdSpy: jest.SpyInstance;
  let unreadSpy: jest.SpyInstance;

  async function createUser(label: string): Promise<string> {
    const row = await prisma.user.create({
      data: {
        email: `gr-${label.toLowerCase()}-${suffix}@example.test`,
        passwordHash: "integration-test",
        name: `${label} ${suffix}`,
      },
      select: { id: true },
    });
    userIds.push(row.id);
    return row.id;
  }

  async function connect(userId: string) {
    const client = await connectClient(port, userId);
    clients.push(client);
    return client;
  }

  async function subscribe(userId: string, roomId: string) {
    const sockets = await io.of("/rooms").in(publisher.userChannel(userId)).fetchSockets();
    for (const socket of sockets) {
      socket.join(publisher.roomChannel(roomId));
    }
  }

  /** Packets on one socket arrive in order, so a barrier proves earlier events were delivered. */
  async function flush() {
    await Promise.all(
      clients.map(async (client, index) => {
        const token = `barrier-${index}-${Math.random()}`;
        const received = new Promise<void>((done) => client.barriers.set(token, done));
        io.of("/rooms").emit("barrier", token);
        await received;
      }),
    );
  }

  function createdBodies(client: Awaited<ReturnType<typeof connect>>, roomId: string) {
    return client.events
      .filter((event) => event.type === "message.created" && event.roomId === roomId)
      .map((event) => event.message?.systemEvent ?? event.message?.body);
  }

  function directoryRecipients(roomId: string): string[][] {
    return directorySpy.mock.calls
      .filter((call) => call[1] === roomId)
      .map((call) => [...(call[0] as string[])].sort());
  }

  function createGroup(callerId: string, memberIds: string[]) {
    return rooms.createGroup(callerId, createGroupRoomSchema.parse({ userIds: memberIds }));
  }

  function post(authorId: string, roomId: string, body: string) {
    return messages.create({ userId: authorId, role: "USER" }, roomId, { body });
  }

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();

    const httpServer = createServer();
    io = new Server(httpServer);
    const namespace = io.of("/rooms");
    namespace.on("connection", (socket) => {
      void socket.join(publisher.userChannel(String(socket.handshake.query.userId)));
    });
    publisher.bind(namespace as unknown as Server);
    await new Promise<void>((done) => httpServer.listen(0, "127.0.0.1", done));
    port = (httpServer.address() as AddressInfo).port;

    const messageFiles = new MessageFilesService(
      prisma,
      {
        deleteObjects: () => Promise.resolve(),
      } as unknown as StorageService,
      fakeFilesSettings(),
    );
    rooms = new RoomsService(prisma, publisher, messageFiles, {
      lockRoomCall: () => Promise.resolve(),
      leaveGroupCall: () => Promise.resolve(null),
      publishGroupDeparture: () => Promise.resolve(),
    } as unknown as CallsService);
    messages = new MessagesService(
      prisma,
      publisher,
      { messageMentioned: () => Promise.resolve() } as never,
      messageFiles,
      { emit() {} } as never,
      new MessageCreateGuards(),
      new PluginEmbedsService(prisma, publisher),
    );
    ada = await createUser("Ada");
    bora = await createUser("Bora");
    cem = await createUser("Cem");
  });

  beforeEach(() => {
    directorySpy = jest.spyOn(publisher, "emitDirectoryChanged");
    createdSpy = jest.spyOn(publisher, "emitMessageCreated");
    unreadSpy = jest.spyOn(publisher, "emitToUser");
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const client of clients.splice(0)) {
      client.socket.close();
    }
  });

  afterAll(async () => {
    const participations = await prisma.roomParticipant.findMany({
      where: { userId: { in: userIds } },
      select: { roomId: true },
    });
    await prisma.room.deleteMany({
      where: { id: { in: participations.map((row) => row.roomId) } },
    });
    await prisma.pluginInstall.deleteMany({ where: { personaUserId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await new Promise<void>((done) => void io.close(() => done()));
    await prisma.$disconnect();
  });

  it("refreshes every affected directory for each lifecycle write", async () => {
    const everyone = [ada, bora, cem].sort();
    const room = await createGroup(ada, [bora, cem]);
    await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: "Release" }));
    await rooms.removeParticipant(bora, room.id, cem);
    await rooms.addParticipant(ada, room.id, { userId: cem });
    await rooms.removeParticipant(cem, room.id, cem);

    expect(directoryRecipients(room.id)).toEqual([
      everyone,
      everyone,
      everyone,
      everyone,
      everyone,
    ]);
  });

  it("emits nothing for rejected and no-op writes", async () => {
    const room = await createGroup(ada, [bora, cem]);
    const outsider = await createUser("Outsider");
    directorySpy.mockClear();
    createdSpy.mockClear();
    unreadSpy.mockClear();

    await expect(rooms.addParticipant(ada, room.id, { userId: cem })).rejects.toThrow();
    await expect(rooms.removeParticipant(ada, room.id, outsider)).rejects.toThrow();
    await rooms.renameGroup(ada, room.id, renameGroupRoomSchema.parse({ name: null }));
    await expect(post(outsider, room.id, "not a member")).rejects.toThrow();

    expect(directorySpy).not.toHaveBeenCalled();
    expect(createdSpy).not.toHaveBeenCalled();
    expect(unreadSpy).not.toHaveBeenCalled();
  });

  it("refreshes directories before fan-out for a user message in a group", async () => {
    const room = await createGroup(ada, [bora, cem]);
    directorySpy.mockClear();
    createdSpy.mockClear();

    await post(bora, room.id, "reorder me");

    expect(directoryRecipients(room.id)).toEqual([[ada, bora, cem].sort()]);
    expect(directorySpy.mock.invocationCallOrder[0]).toBeLessThan(
      createdSpy.mock.invocationCallOrder[0] as number,
    );
  });

  it("refreshes directories for a plugin message in a group", async () => {
    const room = await createGroup(ada, [bora, cem]);
    const persona = await createUser("Persona");
    const pluginId = `gr-${suffix}`;
    await prisma.pluginInstall.create({ data: { pluginId, personaUserId: persona } });
    directorySpy.mockClear();

    await messages.createForPlugin(pluginId, room.id, "from a plugin");

    expect(directoryRecipients(room.id)).toEqual([[ada, bora, cem].sort()]);
  });

  it("stops delivering room events to every connection of a removed participant", async () => {
    const room = await createGroup(ada, [bora, cem]);
    const adaClient = await connect(ada);
    const cemFirst = await connect(cem);
    const cemSecond = await connect(cem);
    await subscribe(ada, room.id);
    await subscribe(cem, room.id);
    await post(ada, room.id, "before removal");

    await rooms.removeParticipant(bora, room.id, cem);
    await post(ada, room.id, "after removal");
    await flush();

    expect(createdBodies(adaClient, room.id)).toEqual([
      "before removal",
      "PARTICIPANT_REMOVED",
      "after removal",
    ]);
    expect(createdBodies(cemFirst, room.id)).toEqual(["before removal"]);
    expect(createdBodies(cemSecond, room.id)).toEqual(["before removal"]);
    expect(cemFirst.events).toContainEqual({ type: "directory.changed", roomId: room.id });
  });

  it("unsubscribes a participant who leaves, including the last one", async () => {
    const room = await createGroup(ada, [bora, cem]);
    const boraClient = await connect(bora);
    await subscribe(bora, room.id);

    await rooms.removeParticipant(bora, room.id, bora);
    await post(ada, room.id, "after bora left");
    await rooms.removeParticipant(cem, room.id, cem);
    await subscribe(ada, room.id);
    await rooms.removeParticipant(ada, room.id, ada);
    await flush();

    expect(createdBodies(boraClient, room.id)).toEqual([]);
    expect(await io.of("/rooms").in(publisher.roomChannel(room.id)).fetchSockets()).toHaveLength(0);
  });
});
