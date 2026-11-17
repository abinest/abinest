import { ErrorCode, pluginInstallItemSchema, updatePluginInstallSchema } from "@abinest/contracts";

import { type AppException } from "../../src/common/errors/app.exception";
import { type MessagesService } from "../../src/messages/messages.service";
import {
  type DiscoveredPlugin,
  type LaunchOptions,
  type PluginHost,
} from "../../src/plugins/plugin-host";
import { type PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { PluginsService } from "../../src/plugins/plugins.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("plugin contracts", () => {
  it("accepts a hello list item and a disable patch", () => {
    expect(
      pluginInstallItemSchema.parse({
        pluginId: "hello",
        enabled: true,
        running: true,
        version: "0.0.1",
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
  let service: PluginsService;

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

  beforeEach(() => {
    jest.clearAllMocks();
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
    service = new PluginsService(
      prisma as unknown as PrismaService,
      host as unknown as PluginHost,
      messages as unknown as MessagesService,
      messageGateway as unknown as PluginMessageGateway,
    );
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
    expect(item.enabled).toBe(false);
  });

  it("setEnabled is idempotent when already enabled", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    host.find.mockResolvedValue(hello());
    host.isRunning.mockReturnValue(true);
    const item = await service.setEnabled("hello", true);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    expect(host.launch).not.toHaveBeenCalled();
    expect(item.running).toBe(true);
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
    expect(item).toMatchObject({ enabled: true, version: "0.0.1" });
    expect(host.launch).toHaveBeenCalledTimes(1);
  });

  it("setEnabled true does not launch a plugin whose manifest is unreadable", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: false });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: true });
    const item = await service.setEnabled("hello", true);
    expect(host.launch).not.toHaveBeenCalled();
    expect(item).toMatchObject({ enabled: true, running: false, version: null });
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
      data: [{ pluginId: "hello", enabled: true, running: true, version: "0.0.1" }],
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
      expect(item).toMatchObject({ enabled: true, running: false });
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

  it("hooks send on construct", () => {
    expect(messageGateway.configure).toHaveBeenCalled();
  });
});
