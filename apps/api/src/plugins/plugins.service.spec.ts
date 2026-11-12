import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode, pluginInstallItemSchema, updatePluginInstallSchema } from "@app/contracts";

import { type AppException } from "../common/errors/app.exception";
import { type AppConfigService } from "../config/app-config.service";
import { type MessagesService } from "../messages/messages.service";
import { type PrismaService } from "../prisma/prisma.service";

import { type PluginHost } from "./plugin-host";
import { type PluginMessageGateway } from "./plugin-message-gateway";
import * as pluginSchema from "./plugin-schema";
import { PluginsService } from "./plugins.service";

jest.mock("./plugin-schema", () => ({
  ...jest.requireActual("./plugin-schema"),
  ensurePluginPostgresSchema: jest.fn(),
}));

jest.mock("../prisma/prisma.service", () => ({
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
  const ensureSchema = pluginSchema.ensurePluginPostgresSchema as jest.MockedFunction<
    typeof pluginSchema.ensurePluginPostgresSchema
  >;
  const host = {
    isRunning: jest.fn().mockReturnValue(false),
    start: jest.fn(),
    stop: jest.fn(),
    watchPlugin: jest.fn(),
    unwatchPlugin: jest.fn(),
    closeWatchers: jest.fn(),
  };
  const messages = {
    createForPlugin: jest.fn(),
  };
  const messageGateway = {
    configure: jest.fn(),
  };
  let pluginsDir = "";
  let service: PluginsService;

  function createService(nodeEnv: "development" | "test" | "production" = "test"): PluginsService {
    return new PluginsService(
      prisma as unknown as PrismaService,
      {
        pluginsDir,
        nodeEnv,
        databaseUrl: "postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=public",
      } as AppConfigService,
      host as unknown as PluginHost,
      messages as unknown as MessagesService,
      messageGateway as unknown as PluginMessageGateway,
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
    host.isRunning.mockReturnValue(false);
    host.start.mockResolvedValue(undefined);
    host.stop.mockResolvedValue(undefined);
    ensureSchema.mockResolvedValue(undefined);
    prisma.$executeRawUnsafe.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(async (fn: (tx: typeof prisma) => Promise<unknown>) =>
      fn(prisma),
    );
    service = createService("test");
  });

  afterEach(async () => {
    if (pluginsDir) {
      await rm(pluginsDir, { recursive: true, force: true });
      pluginsDir = "";
    }
  });

  async function writeHello(
    enabledUpsert = true,
    manifest: { storage?: boolean } = {},
  ): Promise<string> {
    pluginsDir = await mkdtemp(join(tmpdir(), "plugins-"));
    const root = join(pluginsDir, "hello");
    await mkdir(join(root, "dist"), { recursive: true });
    await writeFile(
      join(root, "plugin.json"),
      JSON.stringify({ id: "hello", version: "0.0.1", ...manifest }),
    );
    await writeFile(join(root, "dist/index.js"), "export default { start() {} };\n");
    service = createService("test");
    prisma.pluginInstall.upsert.mockResolvedValue({
      pluginId: "hello",
      enabled: enabledUpsert,
      personaUserId: null,
    });
    return root;
  }

  async function writeHelloWithPersona(
    enabledUpsert = true,
    personaUserId: string | null = null,
  ): Promise<string> {
    const root = await writeHello(enabledUpsert);
    await writeFile(
      join(root, "plugin.json"),
      JSON.stringify({ id: "hello", version: "0.0.1", persona: { name: "Hello" } }),
    );
    prisma.pluginInstall.upsert.mockResolvedValue({
      pluginId: "hello",
      enabled: enabledUpsert,
      personaUserId,
    });
    return root;
  }

  it("inserts an enabled hello row on first boot and starts it", async () => {
    await writeHello(true);
    await service.reconcile();
    expect(prisma.pluginInstall.upsert).toHaveBeenCalledWith({
      where: { pluginId: "hello" },
      create: { pluginId: "hello", enabled: true },
      update: {},
    });
    expect(host.start).toHaveBeenCalledTimes(1);
  });

  it("keeps enabled false and does not start", async () => {
    await writeHello(false);
    await service.reconcile();
    expect(host.start).not.toHaveBeenCalled();
  });

  it("swallows a thrown start so reconcile does not throw", async () => {
    await writeHello(true);
    host.start.mockRejectedValue(new Error("boom"));
    await expect(service.reconcile()).resolves.toBeUndefined();
  });

  it("does not upsert a folder whose manifest id mismatches", async () => {
    pluginsDir = await mkdtemp(join(tmpdir(), "plugins-"));
    const root = join(pluginsDir, "hello");
    await mkdir(root, { recursive: true });
    await writeFile(join(root, "plugin.json"), JSON.stringify({ id: "other", version: "0.0.1" }));
    service = createService("test");
    await service.reconcile();
    expect(prisma.pluginInstall.upsert).not.toHaveBeenCalled();
  });

  it("setEnabled false unwatches then stops a running plugin", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
    const item = await service.setEnabled("hello", false);
    expect(host.unwatchPlugin).toHaveBeenCalledWith("hello");
    expect(host.stop).toHaveBeenCalledWith("hello");
    expect(item.enabled).toBe(false);
  });

  it("setEnabled is idempotent when already enabled", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    host.isRunning.mockReturnValue(true);
    const item = await service.setEnabled("hello", true);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
    expect(host.start).not.toHaveBeenCalled();
    expect(item.running).toBe(true);
  });

  it("throws PLUGIN_NOT_FOUND when the row is missing", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue(null);
    await expect(service.setEnabled("missing", true)).rejects.toMatchObject({
      code: ErrorCode.PLUGIN_NOT_FOUND,
    } satisfies Partial<AppException>);
  });

  it("lists running hello with the on-disk version", async () => {
    await writeHello(true);
    prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "hello", enabled: true }]);
    host.isRunning.mockReturnValue(true);
    await expect(service.list()).resolves.toEqual({
      data: [{ pluginId: "hello", enabled: true, running: true, version: "0.0.1" }],
    });
  });

  it("does not watch on boot when nodeEnv is test", async () => {
    await writeHello(true);
    await service.reconcile();
    expect(host.watchPlugin).not.toHaveBeenCalled();
  });

  it("watches enabled plugins on boot only when nodeEnv is development", async () => {
    await writeHello(true);
    service = createService("development");
    await service.reconcile();
    expect(host.watchPlugin).toHaveBeenCalledWith("hello", "0.0.1", join(pluginsDir, "hello"));
  });

  it("does not watch on boot when nodeEnv is production", async () => {
    await writeHello(true);
    service = createService("production");
    await service.reconcile();
    expect(host.watchPlugin).not.toHaveBeenCalled();
  });

  it("creates a hello persona on first boot", async () => {
    await writeHelloWithPersona(true, null);
    prisma.user.create.mockResolvedValue({ id: "bot-1" });
    prisma.pluginInstall.update.mockResolvedValue({});
    await service.reconcile();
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
    expect(host.start).toHaveBeenCalledTimes(1);
  });

  it("reuses persona and updates only the name", async () => {
    await writeHelloWithPersona(true, "bot-1");
    await writeFile(
      join(pluginsDir, "hello", "plugin.json"),
      JSON.stringify({ id: "hello", version: "0.0.1", persona: { name: "Hello Bot" } }),
    );
    prisma.user.update.mockResolvedValue({});
    await service.reconcile();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "bot-1" },
      data: { name: "Hello Bot" },
    });
    expect(host.start).toHaveBeenCalledTimes(1);
  });

  it("does not create a user when the manifest has no persona", async () => {
    await writeHello(true);
    await service.reconcile();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("does not delete the persona user on disable", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      personaUserId: "bot-1",
    });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
    await service.setEnabled("hello", false);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(host.stop).toHaveBeenCalledWith("hello");
  });

  it("skips schema create when storage is omitted", async () => {
    await writeHello(true);
    await service.reconcile();
    expect(ensureSchema).not.toHaveBeenCalled();
    expect(host.start).toHaveBeenCalledTimes(1);
    expect(host.start).toHaveBeenCalledWith(
      "hello",
      "0.0.1",
      join(pluginsDir, "hello"),
      expect.objectContaining({ migrate: false }),
    );
  });

  it("skips schema create when storage is false", async () => {
    await writeHello(true, { storage: false });
    await service.reconcile();
    expect(ensureSchema).not.toHaveBeenCalled();
    expect(host.start).toHaveBeenCalledTimes(1);
    expect(host.start).toHaveBeenCalledWith(
      "hello",
      "0.0.1",
      join(pluginsDir, "hello"),
      expect.objectContaining({ migrate: false }),
    );
  });

  it("creates schema then starts with migrate true when storage is true", async () => {
    const root = await writeHello(true, { storage: true });
    await service.reconcile();
    expect(ensureSchema).toHaveBeenCalledWith(prisma, "plugin_hello");
    expect(host.start).toHaveBeenCalledWith("hello", "0.0.1", root, {
      schema: "plugin_hello",
      url: "postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=plugin_hello",
      migrate: true,
    });
  });

  it("skips start when schema create throws", async () => {
    await writeHello(true, { storage: true });
    ensureSchema.mockRejectedValue(new Error("cannot create schema"));
    await expect(service.reconcile()).resolves.toBeUndefined();
    expect(host.start).not.toHaveBeenCalled();
  });

  it("passes migrate true once then watches in development", async () => {
    await writeHello(true, { storage: true });
    service = createService("development");
    await service.reconcile();
    expect(host.start).toHaveBeenCalledTimes(1);
    expect(host.start).toHaveBeenCalledWith(
      "hello",
      "0.0.1",
      join(pluginsDir, "hello"),
      expect.objectContaining({ migrate: true }),
    );
    expect(host.watchPlugin).toHaveBeenCalledWith("hello", "0.0.1", join(pluginsDir, "hello"));
  });

  it("does not drop plugin schema on disable", async () => {
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "hello",
      enabled: true,
      personaUserId: "bot-1",
    });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
    await service.setEnabled("hello", false);
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
    expect(host.stop).toHaveBeenCalledWith("hello");
  });

  it("hooks send on construct", async () => {
    expect(messageGateway.configure).toHaveBeenCalled();
  });

  it("skips start when persona create throws", async () => {
    await writeHelloWithPersona(true, null);
    prisma.$transaction.mockRejectedValue(new Error("persona boom"));
    await expect(service.reconcile()).resolves.toBeUndefined();
    expect(host.start).not.toHaveBeenCalled();
  });

  it("watches after enable in development", async () => {
    await writeHello(true);
    service = createService("development");
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: false });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: true });
    await service.setEnabled("hello", true);
    expect(host.watchPlugin).toHaveBeenCalledWith("hello", "0.0.1", join(pluginsDir, "hello"));
  });
});
