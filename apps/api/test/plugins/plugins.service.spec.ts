import { existsSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode, pluginListItemSchema, updatePluginInstallSchema } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { type AppConfigService } from "../../src/config/app-config.service";
import { type MessagesService } from "../../src/messages/messages.service";
import { type RegistryIndex } from "../../src/plugins/dto/registry-index.schema";
import {
  type DiscoveredPlugin,
  type LaunchOptions,
  type PluginHost,
} from "../../src/plugins/plugin-host";
import { type PluginInstaller } from "../../src/plugins/plugin-installer";
import { type PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { type PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { pluginStagingRoot } from "../../src/plugins/plugins-directory";
import { PluginsService } from "../../src/plugins/plugins.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("plugin contracts", () => {
  it("accepts a hello list item and a disable patch", () => {
    expect(
      pluginListItemSchema.parse({
        pluginId: "hello",
        install: { enabled: true, running: true, version: "0.0.1" },
        registry: null,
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
    },
    user: {
      create: jest.fn(),
      update: jest.fn(),
    },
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
  const registry = {
    getIndex: jest.fn(),
  };
  const installer = {
    install: jest.fn(),
  };
  const versions = { core: "0.1.0", sdk: "0.1.0" };
  let pluginsDir: string;
  let service: PluginsService;

  function createService(): PluginsService {
    return new PluginsService(
      prisma as unknown as PrismaService,
      host as unknown as PluginHost,
      messages as unknown as MessagesService,
      messageGateway as unknown as PluginMessageGateway,
      { pluginsDir } as unknown as AppConfigService,
      registry as unknown as PluginRegistryClient,
      installer as unknown as PluginInstaller,
      versions,
    );
  }

  function hello(manifest: Partial<DiscoveredPlugin["manifest"]> = {}): DiscoveredPlugin {
    return {
      pluginId: "hello",
      root: "/plugins/hello",
      manifest: {
        id: "hello",
        version: "0.0.1",
        engines: { core: "^0.1.0", sdk: "^0.1.0" },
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
      create: { pluginId: "hello", enabled: true },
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
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
    const item = await service.setEnabled("hello", false);
    expect(host.stop).toHaveBeenCalledWith("hello");
    expect(item.install?.enabled).toBe(false);
  });

  it("setEnabled is idempotent when already enabled", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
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
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: true });
    const item = await service.setEnabled("hello", true);
    expect(item.install).toMatchObject({ enabled: true, version: "0.0.1" });
    expect(host.launch).toHaveBeenCalledTimes(1);
  });

  it("setEnabled true does not launch a plugin whose manifest is unreadable", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: false });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: true });
    const item = await service.setEnabled("hello", true);
    expect(host.launch).not.toHaveBeenCalled();
    expect(item.install).toEqual({ enabled: true, running: false, version: null });
  });

  it("throws PLUGIN_NOT_FOUND when the row is missing", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue(null);
    await expect(service.setEnabled("missing", true)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_NOT_FOUND,
    } satisfies Partial<AppException>);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
  });

  it("lists running hello with the on-disk version", async () => {
    host.find.mockResolvedValue(hello());
    prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "hello", enabled: true }]);
    host.isRunning.mockReturnValue(true);
    await expect(service.list()).resolves.toEqual({
      registry: { available: true },
      data: [
        {
          pluginId: "hello",
          install: { enabled: true, running: true, version: "0.0.1" },
          registry: null,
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
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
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
      prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: true });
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
                engines: { core: "^0.1.0", sdk: "^0.1.0" },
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
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "hello", enabled: true }]);
      await expect(service.list()).resolves.toEqual({
        registry: { available: false },
        data: [
          {
            pluginId: "hello",
            install: { enabled: true, running: false, version: null },
            registry: null,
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
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
      prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
      const item = await service.setEnabled("hello", false);
      expect(item).toEqual({
        pluginId: "hello",
        install: { enabled: false, running: false, version: null },
        registry: null,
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
            engines: { core: "^0.1.0", sdk: "^0.1.0" },
            persona: { name: "Hello" },
          },
        };
      }

      beforeEach(() => {
        registry.getIndex.mockResolvedValue(registryIndex("0.1.0"));
        prisma.pluginInstall.upsert.mockResolvedValue({
          pluginId: "hello-plugin",
          enabled: true,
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
          create: { pluginId: "hello-plugin", enabled: true },
          update: { enabled: true },
        });
        expect(host.launch).toHaveBeenCalledTimes(1);
        expect(item).toMatchObject({
          pluginId: "hello-plugin",
          install: { enabled: true, running: true, version: "0.1.0" },
          registry: { latestVersion: "0.1.0" },
        });
      });

      it("reports running false and keeps the row when launch fails", async () => {
        host.launch.mockResolvedValue(false);
        const item = await service.install({ pluginId: "hello-plugin" });
        expect(item.install).toEqual({ enabled: true, running: false, version: "0.1.0" });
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

  it("hooks send on construct", () => {
    expect(messageGateway.configure).toHaveBeenCalled();
  });
});
