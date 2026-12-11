import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { ErrorCode, globalSearchQuerySchema } from "@abinest/contracts";
import { config as loadEnv } from "dotenv";

import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { type CallsService } from "../../src/calls/calls.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { MessageCreateGuards } from "../../src/messages/message-create-guards";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { MessagesService } from "../../src/messages/messages.service";
import { type PluginChannelsService } from "../../src/plugin-channels/plugin-channels.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PluginLookupsService } from "../../src/plugin-lookups/plugin-lookups.service";
import { PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";
import { PluginEmbedGateway } from "../../src/plugins/plugin-embed-gateway";
import { type PluginHost } from "../../src/plugins/plugin-host";
import { type PluginInstaller } from "../../src/plugins/plugin-installer";
import { PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";
import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { type PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";
import { PluginsService } from "../../src/plugins/plugins.service";
import { type DiscoveredPlugin, type LaunchOptions } from "../../src/plugins/plugins.types";
import { PrismaService } from "../../src/prisma/prisma.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsService } from "../../src/rooms/rooms.service";
import { SearchService } from "../../src/search/search.service";
import { type StorageService } from "../../src/storage/storage.types";
import { WorkspacesService } from "../../src/workspaces/workspaces.service";
import { mockDeriveKey } from "../config/mock-derive-key";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

describeDb("plugin rooms PostgreSQL flows", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const pluginId = `board-it-${suffix}`;
  const roomName = `Roadmap ${suffix}`;

  let prisma: PrismaService;
  let pluginsDir: string;
  let plugins: PluginsService;
  let workspaces: WorkspacesService;
  let rooms: RoomsService;
  let messages: MessagesService;
  let search: SearchService;
  let userId: string;
  let projectId: string;
  let roomId: string;

  const projectSlug = `pr-it-${suffix}`;
  const workspaceSlug = "main";

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();
    pluginsDir = await mkdtemp(join(tmpdir(), "plugin-rooms-it-"));

    const realtime = {
      emitDirectoryChanged: jest.fn(),
      emitMessageCreated: jest.fn(),
      emitMessageUpdated: jest.fn(),
      emitToUser: jest.fn(),
    } as unknown as RealtimePublisher;
    const messageFiles = new MessageFilesService(prisma, {} as StorageService, fakeFilesSettings());
    const embeds = new PluginEmbedsService(prisma);
    const roomTypes = new PluginRoomTypeRegistry();

    workspaces = new WorkspacesService(prisma, realtime, messageFiles, roomTypes);
    rooms = new RoomsService(prisma, realtime, messageFiles, {} as CallsService);
    messages = new MessagesService(
      prisma,
      realtime,
      {} as never,
      messageFiles,
      { emit() {} } as never,
      new MessageCreateGuards(),
      embeds,
    );
    search = new SearchService(
      prisma,
      { deriveKey: mockDeriveKey("it") } as AppConfigService,
      embeds,
    );

    const version = "0.1.0";
    const manifest = { id: pluginId, version, engines: { core: "^0.1.0", sdk: "^0.1.0" } };
    // Stands in for the worker: a launch registers the room type and a stop drops it.
    const host = {
      find: async () => ({ pluginId, manifest }) as unknown as DiscoveredPlugin,
      launch: async (_plugin: DiscoveredPlugin, options?: LaunchOptions) => {
        await options?.beforeStart?.();
        roomTypes.register(pluginId, "board");
        return true;
      },
      stop: async () => roomTypes.clear(pluginId),
      isRunning: () => roomTypes.has(pluginId, "board"),
    };
    const asset = { name: `${pluginId}.tgz`, url: "https://api.github.com/a" };
    const index = {
      formatVersion: 1,
      plugins: {
        [pluginId]: {
          repository: `abinest/${pluginId}`,
          releases: [
            {
              version,
              prerelease: false,
              publishedAt: "2026-11-18T09:33:01Z",
              manifest,
              assets: { archive: asset, checksum: asset },
            },
          ],
        },
      },
    };
    plugins = new PluginsService(
      prisma,
      host as unknown as PluginHost,
      messages,
      new PluginMessageGateway(),
      embeds,
      new PluginEmbedGateway(),
      {} as PluginChannelsService,
      new PluginChannelGateway(),
      new PluginLookupsService(prisma),
      new PluginLookupGateway(),
      { pluginsDir } as AppConfigService,
      { getIndex: async () => index } as unknown as PluginRegistryClient,
      { install: async () => undefined } as unknown as PluginInstaller,
      { core: version, sdk: version },
      new PasswordHasher(),
    );

    const user = await prisma.user.create({
      data: { email: `pr-it-${suffix}@example.test`, passwordHash: "integration-test" },
    });
    userId = user.id;
    const project = await prisma.project.create({
      data: {
        name: projectSlug,
        slug: projectSlug,
        memberships: { create: { userId, role: "ADMIN" } },
        workspaces: { create: { name: workspaceSlug, slug: workspaceSlug, position: 0 } },
      },
    });
    projectId = project.id;
  });

  afterAll(async () => {
    await prisma.room.deleteMany({ where: { pluginId } });
    await prisma.project.deleteMany({ where: { id: projectId } });
    await prisma.pluginInstall.deleteMany({ where: { pluginId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
    await rm(pluginsDir, { recursive: true, force: true });
  });

  const createRoom = () =>
    workspaces.createRoom(userId, projectSlug, workspaceSlug, {
      name: roomName,
      kind: "PLUGIN",
      pluginId,
      pluginRoomType: "board",
    });

  async function listed() {
    const directory = await rooms.directory(userId);
    return directory.projects
      .flatMap((project) => project.workspaces)
      .flatMap((workspace) => workspace.rooms)
      .find((room) => room.id === roomId);
  }

  async function found() {
    const result = await search.search(
      userId,
      globalSearchQuerySchema.parse({
        q: roomName,
        peopleLimit: 0,
        messagesLimit: 0,
        filesLimit: 0,
      }),
    );
    return result.rooms.items.find((item) => item.id === roomId);
  }

  async function expectMessagesRejected(code: ErrorCode) {
    await expect(messages.list(userId, roomId, { limit: 20, sort: [] })).rejects.toMatchObject({
      code,
    });
    await expect(
      messages.create({ userId, role: "USER" }, roomId, { body: "merhaba" }),
    ).rejects.toMatchObject({ code });
    await expect(prisma.message.count({ where: { roomId } })).resolves.toBe(0);
  }

  async function expectVisible() {
    const identity = { id: pluginId, type: "board" };
    expect(await listed()).toMatchObject({ kind: "PLUGIN", plugin: identity, unreadCount: 0 });
    await expect(rooms.get(userId, roomId)).resolves.toMatchObject({
      kind: "PLUGIN",
      plugin: identity,
      participants: [],
    });
    expect(await found()).toMatchObject({ kind: "PLUGIN", plugin: identity });
    await expectMessagesRejected(ErrorCode.ROOM_KIND_INVALID);
  }

  async function expectHidden() {
    expect(await listed()).toBeUndefined();
    await expect(rooms.get(userId, roomId)).rejects.toMatchObject({
      code: ErrorCode.ROOM_NOT_FOUND,
    });
    expect(await found()).toBeUndefined();
    await expectMessagesRejected(ErrorCode.ROOM_NOT_FOUND);
    await expect(createRoom()).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE,
    });
  }

  it("follows the plugin through disable, uninstall and reinstall", async () => {
    await plugins.install({ pluginId });
    roomId = (await createRoom()).id;
    await expectVisible();

    await plugins.setEnabled(pluginId, false);
    await expectHidden();

    await plugins.uninstall(pluginId, { purgeData: true });
    await expectHidden();
    await expect(prisma.room.findUnique({ where: { id: roomId } })).resolves.toMatchObject({
      pluginId,
      pluginRoomType: "board",
    });

    await plugins.install({ pluginId });
    await expectVisible();
  });
});
