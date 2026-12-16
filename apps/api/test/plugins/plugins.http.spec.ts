import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode, defaultStatusForCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { createCsrfToken } from "../../src/auth/csrf";
import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { MessagesService } from "../../src/messages/messages.service";
import { PluginChannelsService } from "../../src/plugin-channels/plugin-channels.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { PluginLookupsService } from "../../src/plugin-lookups/plugin-lookups.service";
import { PLUGIN_HOST_VERSIONS } from "../../src/plugins/host-versions";
import { PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";
import { PluginChannelRegistry } from "../../src/plugins/plugin-channel-registry";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginEmbedGateway } from "../../src/plugins/plugin-embed-gateway";
import { PluginGatewayController } from "../../src/plugins/plugin-gateway.controller";
import { PluginHost } from "../../src/plugins/plugin-host";
import { PluginInstaller } from "../../src/plugins/plugin-installer";
import { PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";
import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";
import { PluginRouteAccess } from "../../src/plugins/plugin-route-access";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";
import { PluginsController } from "../../src/plugins/plugins.controller";
import { PluginsService } from "../../src/plugins/plugins.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const SECRET = "x".repeat(32);

describe("plugins HTTP", () => {
  let app: INestApplication;
  let host: PluginHost;
  let routes: PluginRouteRegistry;
  let service: PluginsService;
  let pluginsDir: string;

  const sessions = {
    authenticate: jest.fn(),
  };
  const prisma = {
    pluginInstall: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
  };
  const registry = {
    getIndex: jest.fn(),
  };
  const installer = {
    install: jest.fn(),
  };
  const helloIndex = {
    formatVersion: 1,
    plugins: {
      "hello-plugin": {
        repository: "abinest/hello-plugin",
        releases: [
          {
            version: "0.1.0",
            prerelease: false,
            publishedAt: "2026-11-18T09:33:01Z",
            manifest: {
              id: "hello-plugin",
              version: "0.1.0",
              engines: { core: "^0.2.0", sdk: "^0.2.0" },
            },
            assets: {
              archive: { name: "hello-plugin-0.1.0.tgz", url: "https://api.github.com/a" },
              checksum: { name: "hello-plugin-0.1.0.tgz.sha256", url: "https://api.github.com/c" },
            },
          },
        ],
      },
    },
  };
  const admin = { userId: "admin", email: "admin@example.com", role: "ADMIN", sessionId: "s1" };
  const user = { userId: "u1", email: "ada@example.com", role: "USER", sessionId: "s1" };

  beforeAll(async () => {
    pluginsDir = await mkdtemp(join(tmpdir(), "plugins-http-"));
    routes = new PluginRouteRegistry();
    const commands = new PluginCommandRegistry();
    const messageGateway = new PluginMessageGateway();
    const embedGateway = new PluginEmbedGateway();
    const channelGateway = new PluginChannelGateway();
    const lookupGateway = new PluginLookupGateway();
    host = new PluginHost(
      routes,
      commands,
      new PluginRoomTypeRegistry(),
      new PluginChannelRegistry(),
      messageGateway,
      embedGateway,
      channelGateway,
      lookupGateway,
      { pluginWorker: {}, pluginsDir: "/tmp/unused-plugins" } as unknown as AppConfigService,
      async () => undefined,
      { core: "0.3.0", sdk: "0.3.0" },
    );
    const moduleRef = await Test.createTestingModule({
      controllers: [PluginsController, PluginGatewayController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: {
            isProduction: false,
            deriveKey: mockDeriveKey(SECRET),
            corsOrigins: [],
            pluginsDir,
          },
        },
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: prisma },
        { provide: PluginHost, useValue: host },
        {
          provide: PluginRouteAccess,
          useValue: { resolve: jest.fn().mockResolvedValue({ room: null, embed: null }) },
        },
        { provide: PluginRouteRegistry, useValue: routes },
        { provide: PluginCommandRegistry, useValue: commands },
        { provide: PluginMessageGateway, useValue: messageGateway },
        { provide: PluginEmbedGateway, useValue: embedGateway },
        { provide: PluginEmbedsService, useValue: { create: jest.fn() } },
        { provide: PluginChannelsService, useValue: {} },
        { provide: PluginChannelGateway, useValue: channelGateway },
        { provide: PluginLookupsService, useValue: {} },
        { provide: PluginLookupGateway, useValue: lookupGateway },
        { provide: PluginRegistryClient, useValue: registry },
        { provide: PluginInstaller, useValue: installer },
        { provide: PLUGIN_HOST_VERSIONS, useValue: { core: "0.3.0", sdk: "0.3.0" } },
        {
          provide: MessagesService,
          useValue: {
            createForPlugin: jest.fn(),
          },
        },
        PluginsService,
        PasswordHasher,
      ],
    }).compile();

    service = moduleRef.get(PluginsService);
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await rm(pluginsDir, { recursive: true, force: true });
  });

  function http() {
    return request(app.getHttpServer() as never);
  }

  function body(res: { body: unknown }): Record<string, unknown> {
    return res.body as Record<string, unknown>;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    registry.getIndex.mockResolvedValue({ formatVersion: 1, plugins: {} });
    installer.install.mockResolvedValue(undefined);
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/ping",
      auth: "session",
      handle: (req) => ({ userId: req.auth.user?.userId }),
    });
  });

  it("returns userId for a signed-in hello ping", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const res = await http().get("/api/v1/ext/hello/ping").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ userId: "u1" });
  });

  it("maps a plugin call timeout to 504 PLUGIN_TIMEOUT without leaking detail", async () => {
    expect(defaultStatusForCode(ErrorCode.PLUGIN_TIMEOUT)).toBe(504);
    routes.removeAll("hello");
    routes.register("hello", {
      method: "GET",
      path: "/slow",
      auth: "public",
      handle: () => {
        throw new AppException(ErrorCode.PLUGIN_TIMEOUT, {
          detail: "Plugin did not respond in time.",
        });
      },
    });
    const res = await http().get("/api/v1/ext/hello/slow");
    expect(res.status).toBe(504);
    expect(body(res).code).toBe(ErrorCode.PLUGIN_TIMEOUT);
  });

  it("rejects anonymous hello ping with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await http().get("/api/v1/ext/hello/ping");
    expect(res.status).toBe(401);
  });

  it("returns hello calls for a signed-in user", async () => {
    let read = false;
    routes.register("hello", {
      method: "GET",
      path: "/calls",
      auth: "session",
      handle: () => {
        read = true;
        return {
          data: [
            {
              id: "c1",
              roomId: "room-1",
              messageId: "msg-1",
              userId: "u1",
              args: "",
              createdAt: "2026-11-12T00:00:00.000Z",
            },
          ],
        };
      },
    });
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const res = await http().get("/api/v1/ext/hello/calls").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [
        {
          id: "c1",
          roomId: "room-1",
          messageId: "msg-1",
          userId: "u1",
          args: "",
          createdAt: "2026-11-12T00:00:00.000Z",
        },
      ],
    });
    expect(read).toBe(true);
  });

  it("rejects anonymous hello calls with 401 without reading the table", async () => {
    let read = false;
    routes.register("hello", {
      method: "GET",
      path: "/calls",
      auth: "session",
      handle: () => {
        read = true;
        return { data: [] };
      },
    });
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await http().get("/api/v1/ext/hello/calls");
    expect(res.status).toBe(401);
    expect(read).toBe(false);
  });

  it("does not serve hello at /api/v1/ping", async () => {
    const res = await http().get("/api/v1/ping");
    expect(res.status).toBeGreaterThanOrEqual(404);
  });

  it("does not bind a plugin root at /api/v1/ext/hello", async () => {
    const res = await http().get("/api/v1/ext/hello");
    expect(res.status).toBeGreaterThanOrEqual(404);
  });

  it("forbids a USER from listing plugins", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(403);
    expect(body(res).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
  });

  it("rejects unauthenticated plugin list with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await http().get("/api/v1/plugins");
    expect(res.status).toBe(401);
  });

  it("returns PLUGIN_NOT_FOUND for an unknown patch id", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    prisma.pluginInstall.findUnique.mockResolvedValue(null);
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    const res = await http()
      .patch("/api/v1/plugins/missing")
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send({ enabled: true });
    expect(res.status).toBe(404);
    expect(body(res).code).toBe(ErrorCode.PLUGIN_NOT_FOUND);
  });

  it("runs a public GET fixture unauthenticated", async () => {
    routes.register("hello", {
      method: "GET",
      path: "/health",
      auth: "public",
      handle: (req) => ({ user: req.auth.user }),
    });
    const res = await http().get("/api/v1/ext/hello/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: null });
    expect(sessions.authenticate).not.toHaveBeenCalled();
  });

  it("returns 500 problem+json without leaking a thrown handle message", async () => {
    routes.register("hello", {
      method: "GET",
      path: "/boom",
      auth: "public",
      handle: () => {
        throw new Error("secret-token-xyz");
      },
    });
    const res = await http().get("/api/v1/ext/hello/boom");
    expect(res.status).toBe(500);
    expect(body(res).code).toBe(ErrorCode.INTERNAL_ERROR);
    expect(JSON.stringify(res.body)).not.toContain("secret-token-xyz");
  });

  it("maps a tagged plugin rejection to PLUGIN_REJECTED with the plugin code", async () => {
    routes.register("hello", {
      method: "GET",
      path: "/closed",
      auth: "public",
      handle: () => ({
        pluginHttpError: { status: 409, code: "POLL_CLOSED", message: "secret-token-xyz" },
      }),
    });
    const res = await http().get("/api/v1/ext/hello/closed");
    expect(res.status).toBe(409);
    expect(body(res).code).toBe(ErrorCode.PLUGIN_REJECTED);
    expect(res.body).toMatchObject({ pluginCode: "POLL_CLOSED" });
    expect(JSON.stringify(res.body)).not.toContain("secret-token-xyz");
  });

  it("lists running hello for an admin", async () => {
    jest.spyOn(host, "isRunning").mockReturnValue(true);
    prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "hello", enabled: true }]);
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      registry: { available: true },
      data: [
        {
          pluginId: "hello",
          install: expect.objectContaining({ enabled: true, running: true }) as unknown,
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
    jest.restoreAllMocks();
  });

  it("lists an install whose folder is gone as not present", async () => {
    prisma.pluginInstall.findMany.mockResolvedValue([
      { pluginId: "hello", enabled: true, source: "LOCAL" },
    ]);
    sessions.authenticate.mockResolvedValue(admin);
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    const [item] = (res.body as { data: { install: unknown }[] }).data;
    expect(item.install).toEqual({
      enabled: true,
      running: false,
      version: null,
      source: "LOCAL",
      present: false,
    });
  });

  it("lists the listing files of a local plugin from its folder", async () => {
    prisma.pluginInstall.findMany.mockResolvedValue([
      { pluginId: "hello", enabled: true, source: "LOCAL" },
    ]);
    sessions.authenticate.mockResolvedValue(admin);
    await mkdir(join(pluginsDir, "hello"), { recursive: true });
    await writeFile(join(pluginsDir, "hello", "icon.png"), "x");
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    const [item] = (res.body as { data: { listing: unknown }[] }).data;
    expect(item.listing).toMatchObject({
      iconUrl: "/api/v1/plugins/hello/listing/icon?v=local",
      screenshotUrls: [],
      changelogUrl: null,
    });
  });

  it("lists a registry plugin next to installs and reports an unavailable registry", async () => {
    sessions.authenticate.mockResolvedValue(admin);
    prisma.pluginInstall.findMany.mockResolvedValue([]);
    registry.getIndex.mockResolvedValue(helloIndex);
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      registry: { available: true },
      data: [
        {
          pluginId: "hello-plugin",
          install: null,
          registry: { latestVersion: "0.1.0" },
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

    registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
    const down = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(down.status).toBe(200);
    expect(down.body).toEqual({ registry: { available: false }, data: [] });
  });

  it("lists the listing of a registry release", async () => {
    sessions.authenticate.mockResolvedValue(admin);
    prisma.pluginInstall.findMany.mockResolvedValue([]);
    const [release] = helloIndex.plugins["hello-plugin"].releases;
    const listing = { name: "Hello", description: "Says hello", category: "developer-tools" };
    registry.getIndex.mockResolvedValue({
      ...helloIndex,
      plugins: {
        "hello-plugin": {
          repository: "abinest/hello-plugin",
          releases: [{ ...release, manifest: { ...release.manifest, ...listing } }],
        },
      },
    });
    const res = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: [{ pluginId: "hello-plugin", listing }] });
  });

  describe("POST /plugins", () => {
    function post(payload: unknown) {
      const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
      return http()
        .post("/api/v1/plugins")
        .set("Cookie", `sid=raw; csrf=${csrf}`)
        .set("X-CSRF-Token", csrf)
        .send(payload as object);
    }

    it("installs the latest release with 201 and the list item", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      registry.getIndex.mockResolvedValue(helloIndex);
      prisma.pluginInstall.upsert.mockResolvedValue({
        pluginId: "hello-plugin",
        enabled: true,
        personaUserId: null,
      });
      jest.spyOn(host, "find").mockResolvedValue({
        pluginId: "hello-plugin",
        root: "/tmp/unused-plugins/hello-plugin",
        manifest: {
          id: "hello-plugin",
          version: "0.1.0",
          engines: { core: "^0.2.0", sdk: "^0.2.0" },
        },
      });
      jest.spyOn(host, "launch").mockResolvedValue(true);
      jest.spyOn(host, "isRunning").mockReturnValue(true);

      const res = await post({ pluginId: "hello-plugin" });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        pluginId: "hello-plugin",
        install: { enabled: true, running: true, version: "0.1.0" },
        registry: { repository: "abinest/hello-plugin", latestVersion: "0.1.0" },
      });
      expect(installer.install).toHaveBeenCalledTimes(1);
      jest.restoreAllMocks();
    });

    it("rejects an invalid body with 422 before downloading", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const res = await post({ pluginId: "Hello", extra: 1 });
      expect(res.status).toBe(422);
      expect(body(res).code).toBe(ErrorCode.VALIDATION_FAILED);
      expect(registry.getIndex).not.toHaveBeenCalled();
      expect(installer.install).not.toHaveBeenCalled();
    });

    it("maps an unknown plugin to 404 PLUGIN_NOT_IN_REGISTRY", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      registry.getIndex.mockResolvedValue(helloIndex);
      const res = await post({ pluginId: "missing-plugin" });
      expect(res.status).toBe(404);
      expect(body(res).code).toBe(ErrorCode.PLUGIN_NOT_IN_REGISTRY);
    });

    it("forbids a USER", async () => {
      sessions.authenticate.mockResolvedValue(user);
      const res = await post({ pluginId: "hello-plugin" });
      expect(res.status).toBe(403);
      expect(body(res).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
      expect(installer.install).not.toHaveBeenCalled();
    });

    it("rejects a missing session with 401", async () => {
      sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
      const res = await post({ pluginId: "hello-plugin" });
      expect(res.status).toBe(401);
    });
  });

  describe("POST /plugins/:pluginId/update", () => {
    function postUpdate(payload?: object) {
      const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
      const req = http()
        .post("/api/v1/plugins/hello-plugin/update")
        .set("Cookie", `sid=raw; csrf=${csrf}`)
        .set("X-CSRF-Token", csrf);
      return payload ? req.send(payload) : req;
    }

    const item = {
      pluginId: "hello-plugin",
      install: {
        enabled: true,
        running: true,
        version: "0.2.0",
        source: "REGISTRY",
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
    };

    it("returns 200 and the list item", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const update = jest.spyOn(service, "update").mockResolvedValue(item as never);
      const res = await postUpdate();
      expect(res.status).toBe(200);
      expect(res.body).toEqual(item);
      expect(update).toHaveBeenCalledWith("hello-plugin");
      update.mockRestore();
    });

    it("rejects a body with version using 422", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const update = jest.spyOn(service, "update");
      const res = await postUpdate({ version: "0.1.0" });
      expect(res.status).toBe(422);
      expect(body(res).code).toBe(ErrorCode.VALIDATION_FAILED);
      expect(update).not.toHaveBeenCalled();
      update.mockRestore();
    });

    it("forbids a USER", async () => {
      sessions.authenticate.mockResolvedValue(user);
      const update = jest.spyOn(service, "update");
      const res = await postUpdate();
      expect(res.status).toBe(403);
      expect(body(res).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
      expect(update).not.toHaveBeenCalled();
      update.mockRestore();
    });

    it("rejects a missing session with 401", async () => {
      sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
      const res = await postUpdate();
      expect(res.status).toBe(401);
    });

    it("maps a conflict to its problem code", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const update = jest
        .spyOn(service, "update")
        .mockRejectedValue(new AppException(ErrorCode.PLUGIN_UP_TO_DATE));
      const res = await postUpdate();
      expect(res.status).toBe(409);
      expect(body(res).code).toBe(ErrorCode.PLUGIN_UP_TO_DATE);
      update.mockRestore();
    });
  });

  describe("DELETE /plugins/:pluginId", () => {
    function del(query = "") {
      const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
      return http()
        .delete(`/api/v1/plugins/hello-plugin${query}`)
        .set("Cookie", `sid=raw; csrf=${csrf}`)
        .set("X-CSRF-Token", csrf);
    }

    it("answers 204 and keeps data by default", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const uninstall = jest.spyOn(service, "uninstall").mockResolvedValue(undefined);
      const res = await del();
      expect(res.status).toBe(204);
      expect(uninstall).toHaveBeenCalledWith("hello-plugin", { purgeData: false });
      uninstall.mockRestore();
    });

    it("answers 204 for a local plugin whose folder is gone", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      prisma.pluginInstall.findUnique.mockResolvedValue({
        pluginId: "hello-plugin",
        enabled: true,
        source: "LOCAL",
      });
      prisma.pluginInstall.delete.mockResolvedValue({});
      const res = await del();
      expect(res.status).toBe(204);
      expect(prisma.pluginInstall.delete).toHaveBeenCalledWith({
        where: { pluginId: "hello-plugin" },
      });
    });

    it("passes purgeData=true", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const uninstall = jest.spyOn(service, "uninstall").mockResolvedValue(undefined);
      const res = await del("?purgeData=true");
      expect(res.status).toBe(204);
      expect(uninstall).toHaveBeenCalledWith("hello-plugin", { purgeData: true });
      uninstall.mockRestore();
    });

    it("rejects purgeData=maybe and unknown query keys with 422", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const uninstall = jest.spyOn(service, "uninstall");
      for (const query of ["?purgeData=maybe", "?extra=1"]) {
        const res = await del(query);
        expect(res.status).toBe(422);
        expect(body(res).code).toBe(ErrorCode.VALIDATION_FAILED);
      }
      expect(uninstall).not.toHaveBeenCalled();
      uninstall.mockRestore();
    });

    it("forbids a USER", async () => {
      sessions.authenticate.mockResolvedValue(user);
      const uninstall = jest.spyOn(service, "uninstall");
      const res = await del();
      expect(res.status).toBe(403);
      expect(body(res).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
      expect(uninstall).not.toHaveBeenCalled();
      uninstall.mockRestore();
    });

    it("rejects a missing session with 401", async () => {
      sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
      const res = await del();
      expect(res.status).toBe(401);
    });

    it("maps PLUGIN_NOT_MANAGED to 409", async () => {
      sessions.authenticate.mockResolvedValue(admin);
      const uninstall = jest
        .spyOn(service, "uninstall")
        .mockRejectedValue(new AppException(ErrorCode.PLUGIN_NOT_MANAGED));
      const res = await del();
      expect(res.status).toBe(409);
      expect(body(res).code).toBe(ErrorCode.PLUGIN_NOT_MANAGED);
      uninstall.mockRestore();
    });
  });

  it("forbids a USER from patching plugins", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    const res = await http()
      .patch("/api/v1/plugins/hello")
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send({ enabled: false });
    expect(res.status).toBe(403);
    expect(body(res).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
    expect(prisma.pluginInstall.update).not.toHaveBeenCalled();
  });

  it("does not handle ping after disable", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "hello", enabled: false });
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    const patch = await http()
      .patch("/api/v1/plugins/hello")
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send({ enabled: false });
    expect(patch.status).toBe(200);
    expect(body(patch)).toMatchObject({
      pluginId: "hello",
      install: { enabled: false },
      registry: null,
    });

    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const ping = await http().get("/api/v1/ext/hello/ping").set("Cookie", "sid=raw");
    expect(ping.status).toBe(404);
  });

  it("serves ping after re-enable without a second start when already running", async () => {
    const launch = jest.spyOn(host, "launch");
    jest.spyOn(host, "isRunning").mockReturnValue(true);
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    prisma.pluginInstall.findUnique.mockResolvedValue({ pluginId: "hello", enabled: true });
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    const patch = await http()
      .patch("/api/v1/plugins/hello")
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send({ enabled: true });
    expect(patch.status).toBe(200);
    expect(launch).not.toHaveBeenCalled();

    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    const ping = await http().get("/api/v1/ext/hello/ping").set("Cookie", "sid=raw");
    expect(ping.status).toBe(200);
    expect(ping.body).toEqual({ userId: "u1" });
    jest.restoreAllMocks();
  });

  it("enables an incompatible plugin without starting it and keeps serving", async () => {
    const incompatible = {
      pluginId: "newer",
      root: "/tmp/unused-plugins/newer",
      manifest: { id: "newer", version: "1.0.0", engines: { core: ">=0.4.0", sdk: "^0.2.0" } },
    };
    jest.spyOn(host, "find").mockResolvedValue(incompatible);
    const launch = jest.spyOn(host, "launch");
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    prisma.pluginInstall.findUnique.mockResolvedValue({
      pluginId: "newer",
      enabled: false,
      personaUserId: null,
    });
    prisma.pluginInstall.update.mockResolvedValue({ pluginId: "newer", enabled: true });
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    const patch = await http()
      .patch("/api/v1/plugins/newer")
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send({ enabled: true });
    expect(patch.status).toBe(200);
    expect(body(patch)).toMatchObject({
      pluginId: "newer",
      install: { enabled: true, running: false },
    });
    expect(prisma.pluginInstall.update).toHaveBeenCalledWith({
      where: { pluginId: "newer" },
      data: { enabled: true },
    });
    await expect(launch.mock.results[0]?.value).resolves.toBe(false);

    prisma.pluginInstall.findMany.mockResolvedValue([{ pluginId: "newer", enabled: true }]);
    const list = await http().get("/api/v1/plugins").set("Cookie", "sid=raw");
    expect(list.status).toBe(200);
    jest.restoreAllMocks();
  });
});
