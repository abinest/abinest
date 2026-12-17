import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ErrorCode,
  pluginListItemSchema,
  pluginListSchema,
  updatePluginInstallSchema,
} from "@abinest/contracts";
import { Logger } from "@nestjs/common";

import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { AppException } from "../../src/common/errors/app.exception";
import { type AppConfigService } from "../../src/config/app-config.service";
import { type MessagesService } from "../../src/messages/messages.service";
import { type PluginChannelsService } from "../../src/plugin-channels/plugin-channels.service";
import { type PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { type PluginLookupsService } from "../../src/plugin-lookups/plugin-lookups.service";
import {
  type RegistryIndex,
  type RegistryListing,
} from "../../src/plugins/dto/registry-index.schema";
import { type PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";
import { type PluginEmbedGateway } from "../../src/plugins/plugin-embed-gateway";
import { type PluginHost } from "../../src/plugins/plugin-host";
import { type PluginInstaller } from "../../src/plugins/plugin-installer";
import { type PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";
import { type PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { type PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { pluginStagingRoot } from "../../src/plugins/plugins-directory";
import { PluginsService } from "../../src/plugins/plugins.service";
import { type DiscoveredPlugin, type LaunchOptions } from "../../src/plugins/plugins.types";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("plugin contracts", () => {
  it("accepts a hello list item and a disable patch", () => {
    expect(
      pluginListItemSchema.parse({
        pluginId: "hello",
        install: { enabled: true, running: true, version: "0.0.1", source: "LOCAL", present: true },
        registry: null,
        listing: {
          name: null,
          description: null,
          category: null,
          iconUrl: null,
          screenshotUrls: [],
          changelogUrl: null,
        },
      }).pluginId,
    ).toBe("hello");
    expect(updatePluginInstallSchema.parse({ enabled: false })).toEqual({ enabled: false });
  });

  it("rejects extra patch fields and a missing enabled", () => {
    expect(updatePluginInstallSchema.safeParse({ enabled: true, running: true }).success).toBe(
      false,
    );
    expect(updatePluginInstallSchema.safeParse({}).success).toBe(false);
  });
});

describe("PluginsService", () => {
  const prisma = {
    pluginInstall: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      delete: jest.fn(),
    },
    message: { deleteMany: jest.fn() },
    file: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
    $executeRawUnsafe: jest.fn(),
  };
  const host = {
    discover: jest.fn(),
    find: jest.fn(),
    launch: jest.fn(),
    isRunning: jest.fn(),
    stop: jest.fn(),
  };
  const messages = {
    createForPlugin: jest.fn(),
  };
  const messageGateway = {
    configure: jest.fn(),
  };
  const embeds = {
    create: jest.fn(),
  };
  const embedGateway = {
    configure: jest.fn(),
  };
  const channels = {
    publish: jest.fn(),
  };
  const channelGateway = {
    configure: jest.fn(),
  };
  const lookups = {
    lookupUsers: jest.fn(),
    listRoomParticipants: jest.fn(),
  };
  const lookupGateway = {
    configure: jest.fn(),
  };
  const registry = {
    getIndex: jest.fn(),
  };
  const installer = {
    install: jest.fn(),
    stage: jest.fn(),
  };
  const versions = { abinest: "0.3.0" };
  let pluginsDir: string;
  let service: PluginsService;

  function createService(): PluginsService {
    return new PluginsService(
      prisma as unknown as PrismaService,
      host as unknown as PluginHost,
      messages as unknown as MessagesService,
      messageGateway as unknown as PluginMessageGateway,
      embeds as unknown as PluginEmbedsService,
      embedGateway as unknown as PluginEmbedGateway,
      channels as unknown as PluginChannelsService,
      channelGateway as unknown as PluginChannelGateway,
      lookups as unknown as PluginLookupsService,
      lookupGateway as unknown as PluginLookupGateway,
      { pluginsDir } as unknown as AppConfigService,
      registry as unknown as PluginRegistryClient,
      installer as unknown as PluginInstaller,
      versions,
      new PasswordHasher(),
    );
  }

  function hello(manifest: Partial<DiscoveredPlugin["manifest"]> = {}): DiscoveredPlugin {
    return {
      pluginId: "hello",
      root: "/plugins/hello",
      manifest: {
        id: "hello",
        version: "0.0.1",
        engines: { abinest: "^0.2.0" },
        ...manifest,
      },
    };
  }

  function givenInstalled(
    plugin: DiscoveredPlugin,
    row: { enabled?: boolean; persona?: string | null },
  ) {
    host.discover.mockResolvedValue([plugin]);
    host.find.mockResolvedValue(plugin);
    prisma.pluginInstall.upsert.mockResolvedValue({
      pluginId: plugin.pluginId,
      enabled: row.enabled ?? true,
      personaUserId: row.persona ?? null,
    });
  }

  beforeEach(async () => {
    jest.clearAllMocks();
    pluginsDir = await mkdtemp(join(tmpdir(), "plugins-service-"));
    registry.getIndex.mockResolvedValue({ formatVersion: 1, plugins: {} });
    installer.install.mockResolvedValue(undefined);
    host.discover.mockResolvedValue([]);
    host.find.mockResolvedValue(null);
    // Mirrors PluginHost.launch: beforeStart (persona) runs after the engines check and can abort.
    host.launch.mockImplementation(async (_plugin: DiscoveredPlugin, options?: LaunchOptions) =>
      options?.beforeStart ? options.beforeStart() : true,
    );
    host.isRunning.mockReturnValue(false);
    host.stop.mockResolvedValue(undefined);
    prisma.$executeRawUnsafe.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    service = createService();
  });

  afterEach(async () => {
    await chmod(pluginsDir, 0o755).catch(() => undefined);
    await rm(pluginsDir, { recursive: true, force: true });
  });

  describe("plugins directory on boot", () => {
    it("creates a missing directory before discovery", async () => {
      await rm(pluginsDir, { recursive: true, force: true });
      host.discover.mockImplementation(async () => {
        expect(existsSync(pluginsDir)).toBe(true);
        return [];
      });
      await service.onModuleInit();
      expect(host.discover).toHaveBeenCalledTimes(1);
    });

    it("removes a leftover staging folder", async () => {
      await mkdir(join(pluginStagingRoot(pluginsDir), "hello-plugin-x"), { recursive: true });
      await service.onModuleInit();
      expect(existsSync(pluginStagingRoot(pluginsDir))).toBe(false);
    });

    const asRoot = process.getuid?.() === 0;
    (asRoot ? it.skip : it)("fails init for a read-only directory", async () => {
      await chmod(pluginsDir, 0o555);
      await expect(service.onModuleInit()).rejects.toThrow(
        `plugins directory ${pluginsDir} is not writable`,
      );
      expect(host.discover).not.toHaveBeenCalled();
    });
  });

  it("inserts an enabled hello row on first boot and launches it", async () => {
    givenInstalled(hello(), { enabled: true });
    await service.onModuleInit();
    expect(prisma.pluginInstall.upsert).toHaveBeenCalledWith({
      where: { pluginId: "hello" },
      create: { pluginId: "hello", enabled: true, source: "LOCAL" },
      update: {},
    });
    expect(host.launch).toHaveBeenCalledTimes(1);
    expect(host.launch).toHaveBeenCalledWith(hello(), {
      beforeStart: expect.any(Function) as LaunchOptions["beforeStart"],
    });
  });

  it("keeps enabled false and does not launch", async () => {
    givenInstalled(hello(), { enabled: false });
    await service.onModuleInit();
    expect(host.launch).not.toHaveBeenCalled();
  });

  // The host warns about deprecated engines keys on launch, so no launch means no warning.
  it("does not launch a disabled plugin with the deprecated engines keys", async () => {
    givenInstalled(hello({ engines: { core: "^0.2.0", sdk: "^0.2.0" } }), { enabled: false });
    await service.onModuleInit();
    expect(host.launch).not.toHaveBeenCalled();
  });

  it("writes nothing when the host discovers no plugin", async () => {
    await service.onModuleInit();
    expect(prisma.pluginInstall.upsert).not.toHaveBeenCalled();
    expect(host.launch).not.toHaveBeenCalled();
  });

  it("does not create a schema itself; the host owns DDL", async () => {
    givenInstalled(hello({ storage: true }), { enabled: true });
    await service.onModuleInit();
    expect(host.launch).toHaveBeenCalledTimes(1);
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });

  it("setEnabled false stops a running plugin", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      source: "LOCAL",
    });
    prisma.pluginInstall.update.mockResolvedValue({
      pluginId: "hello",
      enabled: false,
      source: "LOCAL",
    });
    const item = await service.setEnabled("hello", false);
    expect(host.stop).toHaveBeenCalledWith("hello");
    expect(item.install?.enabled).toBe(false);
  });

  it("setEnabled is idempotent when already enabled", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      source: "LOCAL",
    });
    host.find.mockResolvedValue(hello());
    host.isRunning.mockReturnValue(true);
    const item = await service.setEnabled("hello", true);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    expect(host.launch).not.toHaveBeenCalled();
    expect(item.install?.running).toBe(true);
  });

  it("setEnabled true launches the plugin", async () => {
    host.find.mockResolvedValue(hello());
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: false,
      personaUserId: null,
    });
    prisma.pluginInstall.update.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      source: "LOCAL",
    });
    const item = await service.setEnabled("hello", true);
    expect(item.install).toMatchObject({ enabled: true, version: "0.0.1" });
    expect(host.launch).toHaveBeenCalledTimes(1);
  });

  it("setEnabled true does not launch a plugin whose manifest is unreadable", async () => {
    await mkdir(join(pluginsDir, "hello"));
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: false,
      source: "LOCAL",
    });
    prisma.pluginInstall.update.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      source: "LOCAL",
    });
    const item = await service.setEnabled("hello", true);
    expect(host.launch).not.toHaveBeenCalled();
    expect(item.install).toEqual({
      enabled: true,
      running: false,
      version: null,
      source: "LOCAL",
      present: true,
    });
  });

  it("lists a plugin whose folder is gone as not present", async () => {
    prisma.pluginInstall.findMany.mockResolvedValue([
      { pluginId: "hello", enabled: true, source: "LOCAL" },
    ]);
    const list = await service.list();
    expect(list.data[0]?.install).toEqual({
      enabled: true,
      running: false,
      version: null,
      source: "LOCAL",
      present: false,
    });
  });

  it("lists a dangling symbolic link as present", async () => {
    await symlink(join(pluginsDir, "nowhere"), join(pluginsDir, "hello"));
    prisma.pluginInstall.findMany.mockResolvedValue([
      { pluginId: "hello", enabled: true, source: "LOCAL" },
    ]);
    const list = await service.list();
    expect(list.data[0]?.install).toMatchObject({ present: true, version: null });
  });

  it("throws PLUGIN_NOT_FOUND when the row is missing", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue(null);
    await expect(service.setEnabled("missing", true)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_NOT_FOUND,
    } satisfies Partial<AppException>);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
  });

  it("lists running hello with the on-disk version", async () => {
    await mkdir(join(pluginsDir, "hello"));
    host.find.mockResolvedValue(hello());
    prisma.pluginInstall.findMany.mockResolvedValue([
      { pluginId: "hello", enabled: true, source: "LOCAL" },
    ]);
    host.isRunning.mockReturnValue(true);
    await expect(service.list()).resolves.toEqual({
      registry: { available: true },
      data: [
        {
          pluginId: "hello",
          install: {
            enabled: true,
            running: true,
            version: "0.0.1",
            source: "LOCAL",
            present: true,
          },
          registry: null,
          listing: {
            name: null,
            description: null,
            category: null,
            iconUrl: null,
            screenshotUrls: [],
            changelogUrl: null,
          },
        },
      ],
    });
  });

  it("creates a hello persona on first boot", async () => {
    givenInstalled(hello({ persona: { name: "Hello" } }), { enabled: true, persona: null });
    prisma.user.create.mockResolvedValue({ id: "bot-1" });
    prisma.pluginInstall.update.mockResolvedValue({});
    await service.onModuleInit();
    const createArg: unknown = (prisma.user.create.mock.calls as unknown[][])[0]?.[0];
    expect(createArg).toMatchObject({
      data: {
        email: "hello@bot.example.com",
        name: "Hello",
        role: "BOT",
        emailVerified: true,
      },
    });
    expect(prisma.pluginInstall.update).toHaveBeenCalledWith({
      where: { pluginId: "hello" },
      data: { personaUserId: "bot-1" },
    });
    expect(host.launch).toHaveBeenCalledTimes(1);
  });

  describe("persona reuse after a data-keeping uninstall", () => {
    it("relinks a kept bot user instead of creating one", async () => {
      givenInstalled(hello({ persona: { name: "Hello" } }), { enabled: true, persona: null });
      prisma.user.findUnique.mockResolvedValue({ id: "bot-kept", role: "BOT" });
      prisma.user.update.mockResolvedValue({});
      prisma.pluginInstall.update.mockResolvedValue({});
      await service.onModuleInit();
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: "hello@bot.example.com" },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.pluginInstall.update).toHaveBeenCalledWith({
        where: { pluginId: "hello" },
        data: { personaUserId: "bot-kept" },
      });
      expect(host.launch).toHaveBeenCalledTimes(1);
    });

    it("creates the persona when no bot user has that email", async () => {
      givenInstalled(hello({ persona: { name: "Hello" } }), { enabled: true, persona: null });
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue({ id: "bot-1" });
      prisma.pluginInstall.update.mockResolvedValue({});
      await service.onModuleInit();
      expect(prisma.user.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("install source", () => {
    it("keeps the stored source of an existing row on boot", async () => {
      givenInstalled(hello(), { enabled: true });
      await service.onModuleInit();
      const arg = (prisma.pluginInstall.upsert.mock.calls as unknown[][])[0]?.[0];
      expect(arg).toMatchObject({ create: { source: "LOCAL" }, update: {} });
    });

    it("lists the source of a registry install", async () => {
      prisma.pluginInstall.findMany.mockResolvedValue([
        { pluginId: "hello", enabled: true, source: "REGISTRY" },
      ]);
      const list = await service.list();
      expect(list.data[0]?.install?.source).toBe("REGISTRY");
    });
  });

  describe("listing", () => {
    const empty = {
      name: null,
      description: null,
      category: null,
      iconUrl: null,
      screenshotUrls: [],
      changelogUrl: null,
    };
    const folder = "listing/hello";

    function publishes(listing: object, files?: RegistryListing): RegistryIndex {
      return {
        formatVersion: 1,
        plugins: {
          hello: {
            repository: "abinest/hello",
            listing: files,
            releases: [
              {
                version: "0.2.0",
                prerelease: false,
                publishedAt: "2026-11-18T09:00:00Z",
                manifest: {
                  id: "hello",
                  version: "0.2.0",
                  engines: { abinest: "^0.2.0" },
                  ...listing,
                },
                assets: {
                  archive: { name: "hello-0.2.0.tgz", url: "https://api.github.com/a" },
                  checksum: { name: "hello-0.2.0.tgz.sha256", url: "https://api.github.com/c" },
                },
              },
            ],
          },
        },
      };
    }

    function installedFrom(source: "LOCAL" | "REGISTRY") {
      prisma.pluginInstall.findMany.mockResolvedValue([
        { pluginId: "hello", enabled: true, source },
      ]);
    }

    async function listed() {
      const list = pluginListSchema.parse(await service.list());
      return list.data[0]?.listing;
    }

    it("comes from the registry before installation", async () => {
      prisma.pluginInstall.findMany.mockResolvedValue([]);
      registry.getIndex.mockResolvedValue(publishes({ name: "Published" }));
      expect(await listed()).toEqual({ ...empty, name: "Published" });
      expect(host.find).not.toHaveBeenCalled();
    });

    it("logs no deprecation warning for a release with the deprecated engines keys", async () => {
      const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
      try {
        prisma.pluginInstall.findMany.mockResolvedValue([]);
        registry.getIndex.mockResolvedValue(
          publishes({ name: "Published", engines: { core: "^0.2.0", sdk: "^0.2.0" } }),
        );
        expect(await listed()).toEqual({ ...empty, name: "Published" });
        expect(warn).not.toHaveBeenCalled();
      } finally {
        warn.mockRestore();
      }
    });

    it("comes only from the manifest for a local plugin", async () => {
      installedFrom("LOCAL");
      registry.getIndex.mockResolvedValue(
        publishes({ name: "Published", description: "Someone else's" }),
      );
      host.find.mockResolvedValue(hello({ name: "Local tool" }));
      expect(await listed()).toEqual({ ...empty, name: "Local tool" });
    });

    it("prefers the registry and fills its gaps from the manifest", async () => {
      installedFrom("REGISTRY");
      registry.getIndex.mockResolvedValue(publishes({ name: "Published" }));
      host.find.mockResolvedValue(hello({ name: "Installed", category: "hr" }));
      expect(await listed()).toEqual({ ...empty, name: "Published", category: "hr" });
      expect(host.find).toHaveBeenCalledTimes(1);
    });

    it("comes from the manifest when the registry cannot be read", async () => {
      installedFrom("REGISTRY");
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      host.find.mockResolvedValue(hello({ name: "Installed" }));
      expect(await listed()).toEqual({ ...empty, name: "Installed" });
    });

    it("is empty when no source declares it", async () => {
      installedFrom("REGISTRY");
      registry.getIndex.mockResolvedValue(publishes({}));
      host.find.mockResolvedValue(hello());
      expect(await listed()).toEqual(empty);
    });

    describe("files", () => {
      const files = {
        version: "0.2.0",
        icon: `${folder}/icon.png`,
        screenshots: [`${folder}/screenshots/01.png`, `${folder}/screenshots/02.webp`],
        changelog: `${folder}/CHANGELOG.md`,
      };
      const urls = {
        iconUrl: "/api/v1/plugins/hello/listing/icon?v=0.2.0",
        screenshotUrls: [
          "/api/v1/plugins/hello/listing/screenshots/0?v=0.2.0",
          "/api/v1/plugins/hello/listing/screenshots/1?v=0.2.0",
        ],
        changelogUrl: "/api/v1/plugins/hello/listing/changelog?v=0.2.0",
      };

      it("are linked for a registry plugin that is not installed", async () => {
        prisma.pluginInstall.findMany.mockResolvedValue([]);
        registry.getIndex.mockResolvedValue(publishes({}, files));
        expect(await listed()).toEqual({ ...empty, ...urls });
      });

      it("are linked for a plugin installed from the registry", async () => {
        installedFrom("REGISTRY");
        registry.getIndex.mockResolvedValue(publishes({}, files));
        host.find.mockResolvedValue(hello());
        expect(await listed()).toEqual({ ...empty, ...urls });
      });

      it("are not linked for a local plugin that shares the id", async () => {
        installedFrom("LOCAL");
        registry.getIndex.mockResolvedValue(publishes({}, files));
        host.find.mockResolvedValue(hello());
        expect(await listed()).toEqual(empty);
      });

      it("are linked from the folder of a local plugin", async () => {
        installedFrom("LOCAL");
        registry.getIndex.mockResolvedValue(publishes({}, files));
        host.find.mockResolvedValue(hello());
        await mkdir(join(pluginsDir, "hello", "screenshots"), { recursive: true });
        await writeFile(join(pluginsDir, "hello", "icon.png"), "x");
        await writeFile(join(pluginsDir, "hello", "screenshots", "01.png"), "x");
        await writeFile(join(pluginsDir, "hello", "screenshots", "02.webp"), "x");
        expect(await listed()).toEqual({
          ...empty,
          iconUrl: "/api/v1/plugins/hello/listing/icon?v=local",
          screenshotUrls: [
            "/api/v1/plugins/hello/listing/screenshots/0?v=local",
            "/api/v1/plugins/hello/listing/screenshots/1?v=local",
          ],
        });
      });

      it("are linked for a local plugin while the registry cannot be read", async () => {
        installedFrom("LOCAL");
        registry.getIndex.mockRejectedValue(
          new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE),
        );
        host.find.mockResolvedValue(hello());
        await mkdir(join(pluginsDir, "hello"), { recursive: true });
        await writeFile(join(pluginsDir, "hello", "CHANGELOG.md"), "x");
        expect((await listed()).changelogUrl).toBe(
          "/api/v1/plugins/hello/listing/changelog?v=local",
        );
      });

      it("are not linked when the registry cannot be read", async () => {
        installedFrom("REGISTRY");
        registry.getIndex.mockRejectedValue(
          new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE),
        );
        host.find.mockResolvedValue(hello());
        expect(await listed()).toEqual(empty);
      });

      it("link only what a partial listing has", async () => {
        prisma.pluginInstall.findMany.mockResolvedValue([]);
        registry.getIndex.mockResolvedValue(
          publishes({}, { version: "0.2.0", changelog: files.changelog }),
        );
        expect(await listed()).toEqual({ ...empty, changelogUrl: urls.changelogUrl });
      });

      it("number the screenshots that remain after an unsafe path is dropped", async () => {
        prisma.pluginInstall.findMany.mockResolvedValue([]);
        registry.getIndex.mockResolvedValue(
          publishes(
            {},
            {
              version: "0.2.0",
              screenshots: [`${folder}/a.png`, "listing/other/b.png", `${folder}/c.png`],
            },
          ),
        );
        expect((await listed()).screenshotUrls).toEqual(urls.screenshotUrls);
      });

      it("change with the listing version", async () => {
        prisma.pluginInstall.findMany.mockResolvedValue([]);
        registry.getIndex.mockResolvedValue(publishes({}, { ...files, version: "0.3.0 beta" }));
        expect((await listed()).iconUrl).toBe("/api/v1/plugins/hello/listing/icon?v=0.3.0%20beta");
      });
    });

    it("is returned by enable and disable", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      host.find.mockResolvedValue(hello({ name: "Local tool" }));
      const item = await service.setEnabled("hello", false);
      expect(item.listing).toEqual({ ...empty, name: "Local tool" });
      expect(host.find).toHaveBeenCalledTimes(1);
    });
  });

  describe("per-plugin lock", () => {
    function deferred() {
      let release!: () => void;
      const promise = new Promise<void>((resolve) => {
        release = resolve;
      });
      return { promise, release };
    }

    it("keeps PLUGIN_ALREADY_INSTALLED for a second concurrent install", async () => {
      const gate = deferred();
      registry.getIndex.mockImplementation(async () => {
        await gate.promise;
        return { formatVersion: 1, plugins: {} };
      });
      const first = service.install({ pluginId: "hello-plugin" });
      await expect(service.install({ pluginId: "hello-plugin" })).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_ALREADY_INSTALLED,
      } satisfies Partial<AppException>);
      gate.release();
      await expect(first).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_NOT_IN_REGISTRY,
      } satisfies Partial<AppException>);
    });

    it("answers PLUGIN_BUSY to a patch while another patch runs", async () => {
      const gate = deferred();
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      prisma.pluginInstall.update.mockImplementation(async () => {
        await gate.promise;
        return {};
      });
      const first = service.setEnabled("hello", false);
      await expect(service.setEnabled("hello", false)).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_BUSY,
      } satisfies Partial<AppException>);
      gate.release();
      await first;
    });

    it("releases the lock after a failure", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValueOnce(null);
      await expect(service.setEnabled("hello", true)).rejects.toMatchObject({
        code: ErrorCode.PLUGIN_NOT_FOUND,
      } satisfies Partial<AppException>);
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      host.find.mockResolvedValue(hello());
      await expect(service.setEnabled("hello", true)).resolves.toMatchObject({ pluginId: "hello" });
    });

    it("skips a reload while the plugin is locked", async () => {
      const gate = deferred();
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      prisma.pluginInstall.update.mockImplementation(async () => {
        await gate.promise;
        return {};
      });
      const patch = service.setEnabled("hello", false);
      await service.reload("hello");
      expect(host.stop).not.toHaveBeenCalled();
      gate.release();
      await patch;
    });
  });

  it("reuses persona and updates only the name", async () => {
    givenInstalled(hello({ persona: { name: "Hello Bot" } }), { enabled: true, persona: "bot-1" });
    prisma.user.update.mockResolvedValue({});
    await service.onModuleInit();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "bot-1" },
      data: { name: "Hello Bot" },
    });
    expect(host.launch).toHaveBeenCalledTimes(1);
  });

  it("does not create a user when the manifest has no persona", async () => {
    givenInstalled(hello(), { enabled: true });
    await service.onModuleInit();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does not delete the persona user or drop the schema on disable", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      personaUserId: "bot-1",
    });
    prisma.pluginInstall.update.mockResolvedValue({
      pluginId: "hello",
      enabled: false,
      source: "LOCAL",
    });
    await service.setEnabled("hello", false);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(host.stop).toHaveBeenCalledWith("hello");
  });

  it("does not start when persona create throws, and keeps booting", async () => {
    givenInstalled(hello({ persona: { name: "Hello" } }), { enabled: true, persona: null });
    prisma.$transaction.mockRejectedValue(new Error("persona boom"));
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    await expect(host.launch.mock.results[0]?.value).resolves.toBe(false);
  });

  describe("incompatible plugin", () => {
    // The host rejects on engines before it calls beforeStart.
    function givenIncompatible() {
      host.launch.mockResolvedValue(false);
    }

    it("creates no persona at boot and keeps the row enabled", async () => {
      givenInstalled(hello({ persona: { name: "Hello" } }), { enabled: true, persona: null });
      givenIncompatible();
      await service.onModuleInit();
      expect(host.launch).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });

    it("does not rename an existing persona at boot", async () => {
      givenInstalled(hello({ persona: { name: "Hello Bot" } }), {
        enabled: true,
        persona: "bot-1",
      });
      givenIncompatible();
      await service.onModuleInit();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it("keeps enabled true and reports not running on enable", async () => {
      host.find.mockResolvedValue(hello({ persona: { name: "Hello" } }));
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: false,
        personaUserId: null,
      });
      prisma.pluginInstall.update.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      givenIncompatible();
      const item = await service.setEnabled("hello", true);
      expect(item.install).toMatchObject({ enabled: true, running: false });
      expect(prisma.pluginInstall.update).toHaveBeenCalledTimes(1);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it("creates or renames no persona on reload and keeps enabled", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        personaUserId: "bot-1",
      });
      host.find.mockResolvedValue(hello({ persona: { name: "Renamed" } }));
      givenIncompatible();
      await service.reload("hello");
      expect(host.stop).toHaveBeenCalledWith("hello");
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });
  });

  describe("reload", () => {
    function givenRow(row: { enabled: boolean; persona?: string | null }) {
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: row.enabled,
        personaUserId: row.persona ?? null,
      });
    }

    it("does nothing for a missing or disabled install row", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue(null);
      await service.reload("hello");
      givenRow({ enabled: false });
      await service.reload("hello");
      expect(host.stop).not.toHaveBeenCalled();
      expect(host.launch).not.toHaveBeenCalled();
    });

    it("stops then launches with migrate false", async () => {
      givenRow({ enabled: true });
      host.find.mockResolvedValue(hello());
      await service.reload("hello");
      expect(host.stop).toHaveBeenCalledWith("hello");
      expect(host.launch).toHaveBeenCalledWith(hello(), {
        migrate: false,
        beforeStart: expect.any(Function) as LaunchOptions["beforeStart"],
      });
      expect(host.stop.mock.invocationCallOrder[0]).toBeLessThan(
        host.launch.mock.invocationCallOrder[0],
      );
    });

    it("reloads a plugin whose worker already died", async () => {
      givenRow({ enabled: true });
      host.find.mockResolvedValue(hello());
      host.isRunning.mockReturnValue(false);
      await service.reload("hello");
      expect(host.launch).toHaveBeenCalledTimes(1);
    });

    it("applies a manifest persona rename", async () => {
      givenRow({ enabled: true, persona: "bot-1" });
      host.find.mockResolvedValue(hello({ persona: { name: "Renamed" } }));
      await service.reload("hello");
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: "bot-1" },
        data: { name: "Renamed" },
      });
      expect(host.launch).toHaveBeenCalled();
    });

    it("leaves the plugin down and enabled when the manifest is unreadable", async () => {
      givenRow({ enabled: true });
      host.find.mockResolvedValue(null);
      await service.reload("hello");
      expect(host.launch).not.toHaveBeenCalled();
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });

    it("keeps enabled true and does not throw when launch fails", async () => {
      givenRow({ enabled: true });
      host.find.mockResolvedValue(hello());
      host.launch.mockResolvedValue(false);
      await expect(service.reload("hello")).resolves.toBeUndefined();
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });

    it("enable via setEnabled still launches with the default migrate", async () => {
      givenRow({ enabled: false });
      prisma.pluginInstall.update.mockResolvedValue({});
      host.find.mockResolvedValue(hello());
      await service.setEnabled("hello", true);
      expect(host.launch).toHaveBeenCalledWith(hello(), {
        beforeStart: expect.any(Function) as LaunchOptions["beforeStart"],
      });
    });
  });

  describe("registry list", () => {
    function registryIndex(...versions: string[]): RegistryIndex {
      return {
        formatVersion: 1,
        plugins: {
          "hello-plugin": {
            repository: "abinest/hello-plugin",
            releases: versions.map((version) => ({
              version,
              prerelease: false,
              publishedAt: "2026-11-18T09:33:01Z",
              manifest: {
                id: "hello-plugin",
                version,
                engines: { abinest: "^0.2.0" },
              },
              assets: {
                archive: { name: `hello-plugin-${version}.tgz`, url: "https://api.github.com/a" },
                checksum: {
                  name: `hello-plugin-${version}.tgz.sha256`,
                  url: "https://api.github.com/c",
                },
              },
            })),
          },
        },
      };
    }

    it("lists a registry plugin that is not installed", async () => {
      registry.getIndex.mockResolvedValue(registryIndex("0.1.0"));
      prisma.pluginInstall.findMany.mockResolvedValue([]);
      await expect(service.list()).resolves.toEqual({
        registry: { available: true },
        data: [
          {
            pluginId: "hello-plugin",
            install: null,
            registry: {
              repository: "abinest/hello-plugin",
              latestVersion: "0.1.0",
              releases: [
                {
                  version: "0.1.0",
                  prerelease: false,
                  publishedAt: "2026-11-18T09:33:01Z",
                  compatible: true,
                },
              ],
            },
            listing: {
              name: null,
              description: null,
              category: null,
              iconUrl: null,
              screenshotUrls: [],
              changelogUrl: null,
            },
          },
        ],
      });
    });

    it("merges rows and registry entries sorted by id", async () => {
      registry.getIndex.mockResolvedValue(registryIndex("0.1.0"));
      prisma.pluginInstall.findMany.mockResolvedValue([
        { pluginId: "local-tool", enabled: false },
        { pluginId: "hello-plugin", enabled: true },
      ]);
      const list = await service.list();
      expect(list.data.map((item) => item.pluginId)).toEqual(["hello-plugin", "local-tool"]);
      expect(list.data[0]).toMatchObject({
        install: { enabled: true },
        registry: { latestVersion: "0.1.0" },
      });
      expect(list.data[1]).toMatchObject({ install: { enabled: false }, registry: null });
    });

    it("still lists installed plugins when the registry is unavailable", async () => {
      await mkdir(join(pluginsDir, "hello"));
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      prisma.pluginInstall.findMany.mockResolvedValue([
        { pluginId: "hello", enabled: true, source: "LOCAL" },
      ]);
      await expect(service.list()).resolves.toEqual({
        registry: { available: false },
        data: [
          {
            pluginId: "hello",
            install: {
              enabled: true,
              running: false,
              version: null,
              source: "LOCAL",
              present: true,
            },
            registry: null,
            listing: {
              name: null,
              description: null,
              category: null,
              iconUrl: null,
              screenshotUrls: [],
              changelogUrl: null,
            },
          },
        ],
      });
    });

    it("lets an unexpected registry error propagate", async () => {
      registry.getIndex.mockRejectedValue(new Error("bug"));
      prisma.pluginInstall.findMany.mockResolvedValue([]);
      await expect(service.list()).rejects.toThrow("bug");
    });

    it("returns registry null from PATCH when the registry is unavailable", async () => {
      await mkdir(join(pluginsDir, "hello"));
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello",
        enabled: true,
        source: "LOCAL",
      });
      prisma.pluginInstall.update.mockResolvedValue({
        pluginId: "hello",
        enabled: false,
        source: "LOCAL",
      });
      const item = await service.setEnabled("hello", false);
      expect(item).toEqual({
        pluginId: "hello",
        install: {
          enabled: false,
          running: false,
          version: null,
          source: "LOCAL",
          present: true,
        },
        registry: null,
        listing: {
          name: null,
          description: null,
          category: null,
          iconUrl: null,
          screenshotUrls: [],
          changelogUrl: null,
        },
      });
    });

    describe("install", () => {
      function helloPlugin(version = "0.1.0"): DiscoveredPlugin {
        return {
          pluginId: "hello-plugin",
          root: join(pluginsDir, "hello-plugin"),
          manifest: {
            id: "hello-plugin",
            version,
            engines: { abinest: "^0.2.0" },
            persona: { name: "Hello" },
          },
        };
      }

      beforeEach(() => {
        registry.getIndex.mockResolvedValue(registryIndex("0.1.0"));
        prisma.pluginInstall.upsert.mockResolvedValue({
          pluginId: "hello-plugin",
          enabled: true,
          source: "REGISTRY",
          personaUserId: "bot-1",
        });
        prisma.user.update.mockResolvedValue({});
        host.find.mockResolvedValue(helloPlugin());
      });

      async function expectCode(promise: Promise<unknown>, code: ErrorCode): Promise<void> {
        await expect(promise).rejects.toMatchObject({ code } satisfies Partial<AppException>);
      }

      it("installs the latest release, enables it and launches it", async () => {
        host.isRunning.mockReturnValue(true);
        const item = await service.install({ pluginId: "hello-plugin" });
        expect(installer.install).toHaveBeenCalledWith(
          "hello-plugin",
          expect.objectContaining({ version: "0.1.0" }),
          pluginsDir,
        );
        expect(prisma.pluginInstall.upsert).toHaveBeenCalledWith({
          where: { pluginId: "hello-plugin" },
          create: { pluginId: "hello-plugin", enabled: true, source: "REGISTRY" },
          update: { enabled: true, source: "REGISTRY" },
        });
        expect(host.launch).toHaveBeenCalledTimes(1);
        expect(item).toMatchObject({
          pluginId: "hello-plugin",
          install: { enabled: true, running: true, version: "0.1.0", source: "REGISTRY" },
          registry: { latestVersion: "0.1.0" },
        });
      });

      it("reports running false and keeps the row when launch fails", async () => {
        installer.install.mockImplementation(async () => {
          await mkdir(join(pluginsDir, "hello-plugin"));
        });
        host.launch.mockResolvedValue(false);
        const item = await service.install({ pluginId: "hello-plugin" });
        expect(item.install).toEqual({
          enabled: true,
          running: false,
          version: "0.1.0",
          source: "REGISTRY",
          present: true,
        });
        expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
      });

      it("enables an earlier disabled row and reuses its persona", async () => {
        await service.install({ pluginId: "hello-plugin" });
        const launchOptions = (host.launch.mock.calls as unknown[][])[0]?.[1] as LaunchOptions;
        await launchOptions.beforeStart?.();
        expect(prisma.user.create).not.toHaveBeenCalled();
        expect(prisma.user.update).toHaveBeenCalledWith({
          where: { id: "bot-1" },
          data: { name: "Hello" },
        });
      });

      it("refuses an existing plugin folder without downloading", async () => {
        await mkdir(join(pluginsDir, "hello-plugin"));
        await expectCode(
          service.install({ pluginId: "hello-plugin" }),
          ErrorCode.PLUGIN_ALREADY_INSTALLED,
        );
        expect(registry.getIndex).not.toHaveBeenCalled();
        expect(installer.install).not.toHaveBeenCalled();
      });

      it("refuses a second install of the same id while one is in flight", async () => {
        let finish: () => void = () => undefined;
        installer.install.mockReturnValueOnce(new Promise<void>((done) => (finish = done)));
        const first = service.install({ pluginId: "hello-plugin" });
        await expectCode(
          service.install({ pluginId: "hello-plugin" }),
          ErrorCode.PLUGIN_ALREADY_INSTALLED,
        );
        finish();
        await expect(first).resolves.toMatchObject({ pluginId: "hello-plugin" });
        expect(installer.install).toHaveBeenCalledTimes(1);
      });

      it("retries once against a fresh index for an unknown version", async () => {
        registry.getIndex.mockImplementation(async (options?: { fresh?: boolean }) =>
          options?.fresh ? registryIndex("0.3.0", "0.1.0") : registryIndex("0.1.0"),
        );
        host.find.mockResolvedValue(helloPlugin("0.3.0"));
        await service.install({ pluginId: "hello-plugin", version: "0.3.0" });
        expect(registry.getIndex).toHaveBeenLastCalledWith({ fresh: true });
        expect(installer.install).toHaveBeenCalledWith(
          "hello-plugin",
          expect.objectContaining({ version: "0.3.0" }),
          pluginsDir,
        );
      });

      it("answers PLUGIN_NOT_IN_REGISTRY when the fresh index lacks it too", async () => {
        await expectCode(
          service.install({ pluginId: "other-plugin" }),
          ErrorCode.PLUGIN_NOT_IN_REGISTRY,
        );
        expect(registry.getIndex).toHaveBeenCalledTimes(2);
        expect(installer.install).not.toHaveBeenCalled();
      });

      it("answers PLUGIN_REGISTRY_UNAVAILABLE when no index can be read", async () => {
        registry.getIndex.mockRejectedValue(
          new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE),
        );
        await expectCode(
          service.install({ pluginId: "hello-plugin" }),
          ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE,
        );
      });

      it("writes no row when the installer fails, and frees the id", async () => {
        installer.install.mockRejectedValueOnce(new AppException(ErrorCode.PLUGIN_ARCHIVE_INVALID));
        await expectCode(
          service.install({ pluginId: "hello-plugin" }),
          ErrorCode.PLUGIN_ARCHIVE_INVALID,
        );
        expect(prisma.pluginInstall.upsert).not.toHaveBeenCalled();
        expect(host.launch).not.toHaveBeenCalled();
        await expect(service.install({ pluginId: "hello-plugin" })).resolves.toBeDefined();
      });
    });
  });

  describe("update", () => {
    const registryRow = {
      pluginId: "hello-plugin",
      enabled: true,
      source: "REGISTRY",
      personaUserId: null,
    };

    function index(...versions: string[]): RegistryIndex {
      return {
        formatVersion: 1,
        plugins: {
          "hello-plugin": {
            repository: "abinest/hello-plugin",
            releases: versions.map((version) => ({
              version,
              prerelease: false,
              publishedAt: "2026-11-18T09:33:01Z",
              manifest: {
                id: "hello-plugin",
                version,
                engines: { abinest: "^0.2.0" },
              },
              assets: {
                archive: { name: `hello-plugin-${version}.tgz`, url: "https://api.github.com/a" },
                checksum: {
                  name: `hello-plugin-${version}.tgz.sha256`,
                  url: "https://api.github.com/c",
                },
              },
            })),
          },
        },
      };
    }

    function plugin(version: string): DiscoveredPlugin {
      return {
        pluginId: "hello-plugin",
        root: join(pluginsDir, "hello-plugin"),
        manifest: {
          id: "hello-plugin",
          version,
          engines: { abinest: "^0.2.0" },
        },
      };
    }

    async function writeVersion(dir: string, version: string): Promise<void> {
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, "plugin.json"), version);
    }

    function folderVersion(): Promise<string> {
      return readFile(join(pluginsDir, "hello-plugin", "plugin.json"), "utf8");
    }

    async function expectCode(promise: Promise<unknown>, code: ErrorCode): Promise<void> {
      await expect(promise).rejects.toMatchObject({ code } satisfies Partial<AppException>);
    }

    beforeEach(async () => {
      registry.getIndex.mockResolvedValue(index("0.2.0", "0.1.0"));
      prisma.pluginInstall.findUnique.mockResolvedValue(registryRow);
      await writeVersion(join(pluginsDir, "hello-plugin"), "0.1.0");
      installer.stage.mockImplementation(async () => {
        const staged = join(pluginStagingRoot(pluginsDir), "hello-plugin-new");
        await writeVersion(staged, "0.2.0");
        return staged;
      });
      host.find.mockResolvedValueOnce(plugin("0.1.0")).mockResolvedValue(plugin("0.2.0"));
    });

    it("swaps in the latest release and relaunches with migrations", async () => {
      host.isRunning.mockReturnValue(true);
      const item = await service.update("hello-plugin");
      expect(await folderVersion()).toBe("0.2.0");
      expect(existsSync(join(pluginStagingRoot(pluginsDir), "hello-plugin-old"))).toBe(false);
      expect(host.stop).toHaveBeenCalledWith("hello-plugin");
      expect(host.launch).toHaveBeenCalledTimes(1);
      const options = (host.launch.mock.calls as unknown[][])[0]?.[1] as LaunchOptions;
      expect(options.migrate).toBeUndefined();
      expect(registry.getIndex).toHaveBeenCalledWith({ fresh: true });
      expect(item).toMatchObject({
        pluginId: "hello-plugin",
        install: { enabled: true, running: true, version: "0.2.0", source: "REGISTRY" },
      });
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });

    it("replaces a disabled plugin without starting it", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ ...registryRow, enabled: false });
      const item = await service.update("hello-plugin");
      expect(await folderVersion()).toBe("0.2.0");
      expect(host.launch).not.toHaveBeenCalled();
      expect(item.install?.enabled).toBe(false);
    });

    it("answers PLUGIN_UP_TO_DATE for an equal or newer install", async () => {
      host.find.mockReset();
      host.find.mockResolvedValue(plugin("0.2.0"));
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_UP_TO_DATE);
      host.find.mockResolvedValue(plugin("0.3.0"));
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_UP_TO_DATE);
      expect(installer.stage).not.toHaveBeenCalled();
      expect(host.stop).not.toHaveBeenCalled();
    });

    it("compares versions numerically", async () => {
      registry.getIndex.mockResolvedValue(index("0.10.0", "0.9.0"));
      host.find.mockReset();
      host.find.mockResolvedValueOnce(plugin("0.9.0")).mockResolvedValue(plugin("0.10.0"));
      await expect(service.update("hello-plugin")).resolves.toBeDefined();
    });

    it("answers PLUGIN_NOT_FOUND without a row", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue(null);
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_NOT_FOUND);
    });

    it("refuses a local plugin before touching anything", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ ...registryRow, source: "LOCAL" });
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_NOT_MANAGED);
      expect(registry.getIndex).not.toHaveBeenCalled();
      expect(host.stop).not.toHaveBeenCalled();
    });

    it("refuses a local plugin whose folder is gone", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ ...registryRow, source: "LOCAL" });
      await rm(join(pluginsDir, "hello-plugin"), { recursive: true });
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_NOT_MANAGED);
      expect(installer.stage).not.toHaveBeenCalled();
      expect(host.stop).not.toHaveBeenCalled();
    });

    it("refuses a symlinked plugin folder", async () => {
      const real = join(pluginsDir, "..", "checkout");
      await writeVersion(real, "dev");
      await rm(join(pluginsDir, "hello-plugin"), { recursive: true });
      await symlink(real, join(pluginsDir, "hello-plugin"));
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_NOT_MANAGED);
      expect(host.stop).not.toHaveBeenCalled();
      expect(await readFile(join(real, "plugin.json"), "utf8")).toBe("dev");
      await rm(real, { recursive: true, force: true });
    });

    it("answers PLUGIN_NOT_IN_REGISTRY when the fresh index lacks the plugin", async () => {
      registry.getIndex.mockResolvedValue({ formatVersion: 1, plugins: {} });
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_NOT_IN_REGISTRY);
      expect(host.stop).not.toHaveBeenCalled();
    });

    it("answers PLUGIN_REGISTRY_UNAVAILABLE without stopping the plugin", async () => {
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE);
      expect(host.stop).not.toHaveBeenCalled();
    });

    it("answers PLUGIN_INCOMPATIBLE when no release fits this host", async () => {
      const incompatible = index("0.2.0");
      const release = incompatible.plugins["hello-plugin"].releases[0];
      release.manifest = {
        id: "hello-plugin",
        version: "0.2.0",
        engines: { abinest: "^99.0.0" },
      };
      registry.getIndex.mockResolvedValue(incompatible);
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_INCOMPATIBLE);
    });

    it("leaves the running plugin alone when verification fails", async () => {
      installer.stage.mockRejectedValue(new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED));
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_DOWNLOAD_FAILED);
      expect(host.stop).not.toHaveBeenCalled();
      expect(await folderVersion()).toBe("0.1.0");
    });

    it("restores the old folder and stays stopped when the launch fails", async () => {
      host.launch.mockResolvedValue(false);
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_UPDATE_FAILED);
      expect(await folderVersion()).toBe("0.1.0");
      expect(existsSync(join(pluginStagingRoot(pluginsDir), "hello-plugin-old"))).toBe(false);
      expect(host.launch).toHaveBeenCalledTimes(1);
      expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    });

    it("frees the lock after a failed update", async () => {
      host.launch.mockResolvedValueOnce(false);
      await expectCode(service.update("hello-plugin"), ErrorCode.PLUGIN_UPDATE_FAILED);
      host.find.mockReset();
      host.find.mockResolvedValueOnce(plugin("0.1.0")).mockResolvedValue(plugin("0.2.0"));
      await expect(service.update("hello-plugin")).resolves.toBeDefined();
    });
  });

  describe("uninstall", () => {
    const row = {
      pluginId: "hello-plugin",
      enabled: true,
      source: "REGISTRY",
      personaUserId: "bot-1",
    };
    let calls: string[];

    function folder(): string {
      return join(pluginsDir, "hello-plugin");
    }

    async function expectCode(promise: Promise<unknown>, code: ErrorCode): Promise<void> {
      await expect(promise).rejects.toMatchObject({ code } satisfies Partial<AppException>);
    }

    beforeEach(async () => {
      calls = [];
      prisma.pluginInstall.findUnique.mockResolvedValue(row);
      await mkdir(folder(), { recursive: true });
      await writeFile(join(folder(), "plugin.json"), "{}");
      host.stop.mockImplementation(async () => {
        calls.push("stop");
      });
      prisma.pluginInstall.delete.mockImplementation(async () => {
        calls.push("row");
      });
    });

    it("keeps persona, messages and schema by default", async () => {
      await service.uninstall("hello-plugin", { purgeData: false });
      expect(calls).toEqual(["stop", "row"]);
      expect(existsSync(folder())).toBe(false);
      expect(existsSync(join(pluginStagingRoot(pluginsDir), "hello-plugin-removed"))).toBe(false);
      expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
    });

    it("removes a disabled plugin without starting it", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ ...row, enabled: false });
      await service.uninstall("hello-plugin", { purgeData: false });
      expect(host.launch).not.toHaveBeenCalled();
      expect(existsSync(folder())).toBe(false);
    });

    it("still deletes the row when the folder is already gone", async () => {
      await rm(folder(), { recursive: true });
      await service.uninstall("hello-plugin", { purgeData: false });
      expect(prisma.pluginInstall.delete).toHaveBeenCalledWith({
        where: { pluginId: "hello-plugin" },
      });
    });

    it("answers PLUGIN_NOT_FOUND without a row", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue(null);
      await expectCode(
        service.uninstall("hello-plugin", { purgeData: false }),
        ErrorCode.PLUGIN_NOT_FOUND,
      );
    });

    it("refuses a local plugin and changes nothing", async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ ...row, source: "LOCAL" });
      await expectCode(
        service.uninstall("hello-plugin", { purgeData: true }),
        ErrorCode.PLUGIN_NOT_MANAGED,
      );
      expect(host.stop).not.toHaveBeenCalled();
      expect(existsSync(folder())).toBe(true);
    });

    describe("when the folder is gone", () => {
      beforeEach(async () => {
        await rm(folder(), { recursive: true });
        prisma.pluginInstall.findUnique.mockResolvedValue({ ...row, source: "LOCAL" });
      });

      it("clears a local plugin and keeps its schema, persona and messages", async () => {
        await service.uninstall("hello-plugin", { purgeData: false });
        expect(calls).toEqual(["stop", "row"]);
        expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
        expect(prisma.message.deleteMany).not.toHaveBeenCalled();
        expect(prisma.file.deleteMany).not.toHaveBeenCalled();
        expect(prisma.user.delete).not.toHaveBeenCalled();
      });

      it("drops the schema of a local plugin with purgeData", async () => {
        await service.uninstall("hello-plugin", { purgeData: true });
        expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
          'DROP SCHEMA IF EXISTS "p_hello_plugin" CASCADE',
        );
      });

      it("still refuses a dangling symbolic link", async () => {
        await symlink(join(pluginsDir, "nowhere"), folder());
        await expectCode(
          service.uninstall("hello-plugin", { purgeData: true }),
          ErrorCode.PLUGIN_NOT_MANAGED,
        );
        expect(host.stop).not.toHaveBeenCalled();
        expect(prisma.pluginInstall.delete).not.toHaveBeenCalled();
      });
    });

    it("refuses a symlinked folder and leaves its target alone", async () => {
      const real = join(pluginsDir, "..", "checkout-uninstall");
      await mkdir(real, { recursive: true });
      await writeFile(join(real, "plugin.json"), "dev");
      await rm(folder(), { recursive: true });
      await symlink(real, folder());
      await expectCode(
        service.uninstall("hello-plugin", { purgeData: true }),
        ErrorCode.PLUGIN_NOT_MANAGED,
      );
      expect(await readFile(join(real, "plugin.json"), "utf8")).toBe("dev");
      expect(host.stop).not.toHaveBeenCalled();
      await rm(real, { recursive: true, force: true });
    });

    it("drops the plugin schema after the row and never touches the persona", async () => {
      prisma.$executeRawUnsafe.mockImplementation(async () => {
        calls.push("drop");
      });
      await service.uninstall("hello-plugin", { purgeData: true });
      expect(calls).toEqual(["stop", "row", "drop"]);
      expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
        'DROP SCHEMA IF EXISTS "p_hello_plugin" CASCADE',
      );
      expect(prisma.message.deleteMany).not.toHaveBeenCalled();
      expect(prisma.file.deleteMany).not.toHaveBeenCalled();
      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(existsSync(folder())).toBe(false);
    });

    it("restores the folder and drops nothing when the row delete fails", async () => {
      prisma.pluginInstall.delete.mockRejectedValue(new Error("db"));
      await expect(service.uninstall("hello-plugin", { purgeData: true })).rejects.toThrow("db");
      expect(existsSync(join(folder(), "plugin.json"))).toBe(true);
      expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
    });

    it("keeps the folder removed when the schema drop fails", async () => {
      prisma.$executeRawUnsafe.mockRejectedValue(new Error("ddl"));
      await expect(service.uninstall("hello-plugin", { purgeData: true })).rejects.toThrow("ddl");
      expect(existsSync(folder())).toBe(false);
    });

    it("frees the lock after a failure", async () => {
      prisma.pluginInstall.delete.mockRejectedValueOnce(new Error("db"));
      await expect(service.uninstall("hello-plugin", { purgeData: false })).rejects.toThrow("db");
      await expect(
        service.uninstall("hello-plugin", { purgeData: false }),
      ).resolves.toBeUndefined();
    });
  });

  it("hooks send on construct", () => {
    expect(messageGateway.configure).toHaveBeenCalled();
  });

  describe("embed bridge", () => {
    function handlers() {
      const [configured] = embedGateway.configure.mock.calls[0] as [
        Parameters<PluginEmbedGateway["configure"]>[0],
      ];
      return configured;
    }

    it("creates embeds on behalf of the calling plugin", async () => {
      embeds.create.mockResolvedValue({ id: "cm3x" });
      const input = { roomId: "r1", kind: "poll", ref: "p1" };
      await expect(handlers().create("poll-plugin", input)).resolves.toEqual({ id: "cm3x" });
      expect(embeds.create).toHaveBeenCalledWith("poll-plugin", input);
    });
  });

  it("hands the channel service to the host's channel port", () => {
    expect(channelGateway.configure).toHaveBeenCalledWith(channels);
  });

  describe("lookup bridge", () => {
    function configured() {
      const [handlers] = lookupGateway.configure.mock.calls[0] as [
        Parameters<PluginLookupGateway["configure"]>[0],
      ];
      return handlers;
    }

    it("forwards lookups to the lookup service", async () => {
      const page = { data: [], nextCursor: null, hasMore: false };
      lookups.lookupUsers.mockResolvedValue([]);
      lookups.listRoomParticipants.mockResolvedValue(page);

      await expect(configured().lookupUsers(["u1"])).resolves.toEqual([]);
      await expect(configured().listRoomParticipants("r1", { limit: 5 })).resolves.toEqual(page);

      expect(lookups.lookupUsers).toHaveBeenCalledWith(["u1"]);
      expect(lookups.listRoomParticipants).toHaveBeenCalledWith("r1", { limit: 5 });
    });
  });
});
