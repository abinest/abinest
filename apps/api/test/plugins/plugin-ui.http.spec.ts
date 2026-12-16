import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";

import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { PluginChannelGateway } from "../../src/plugins/plugin-channel-gateway";
import { PluginChannelRegistry } from "../../src/plugins/plugin-channel-registry";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginEmbedGateway } from "../../src/plugins/plugin-embed-gateway";
import { PluginHost } from "../../src/plugins/plugin-host";
import { PluginLookupGateway } from "../../src/plugins/plugin-lookup-gateway";
import { PluginMessageGateway } from "../../src/plugins/plugin-message-gateway";
import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";
import { PluginRouteRegistry } from "../../src/plugins/plugin-route-registry";
import { PluginUiController } from "../../src/plugins/plugin-ui.controller";
import { mockDeriveKey } from "../config/mock-derive-key";

const SECRET = "x".repeat(32);
const SCRIPT = "export default { setup() {} };\n";
const STYLE = ".b{color:red}\n";

async function writePlugin(
  dir: string,
  id: string,
  manifest: Record<string, unknown>,
  files: Record<string, string>,
): Promise<void> {
  const root = join(dir, id);
  await mkdir(join(root, "dist"), { recursive: true });
  await writeFile(
    join(root, "plugin.json"),
    JSON.stringify({
      id,
      version: "0.0.1",
      engines: { core: "^0.2.0", sdk: "^0.2.0" },
      ...manifest,
    }),
  );
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(root, name), content);
  }
}

describe("plugin panel entries HTTP", () => {
  let app: INestApplication;
  let dir: string;
  let host: PluginHost;
  const roomTypes = new PluginRoomTypeRegistry();
  const running = new Set<string>();
  const sessions = { authenticate: jest.fn() };

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "plugin-ui-"));
    await writePlugin(
      dir,
      "hello",
      { ui: true },
      {
        "dist/index.js": "export default {};",
        "dist/ui.js": SCRIPT,
        "dist/ui.css": STYLE,
      },
    );
    await writePlugin(dir, "alpha", { ui: true }, { "dist/ui.js": SCRIPT });
    await writePlugin(dir, "plain", {}, { "dist/ui.js": SCRIPT, "dist/ui.css": STYLE });
    await writePlugin(dir, "noscript", { ui: true }, { "dist/ui.css": STYLE });

    const config = { pluginsDir: dir, pluginWorker: {} } as unknown as AppConfigService;
    host = new PluginHost(
      new PluginRouteRegistry(),
      new PluginCommandRegistry(),
      roomTypes,
      new PluginChannelRegistry(),
      new PluginMessageGateway(),
      new PluginEmbedGateway(),
      new PluginChannelGateway(),
      new PluginLookupGateway(),
      config,
      async () => undefined,
      { core: "0.3.0", sdk: "0.3.0" },
    );
    jest.spyOn(host, "isRunning").mockImplementation((id) => running.has(id));

    const moduleRef = await Test.createTestingModule({
      controllers: [PluginUiController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] },
        },
        { provide: SessionService, useValue: sessions },
        { provide: PluginHost, useValue: host },
        { provide: PluginRoomTypeRegistry, useValue: roomTypes },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await rm(dir, { recursive: true, force: true });
  });

  beforeEach(() => {
    running.clear();
    running.add("hello");
    running.add("alpha");
    running.add("plain");
    running.add("noscript");
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
  });

  function get(path: string) {
    return request(app.getHttpServer() as never)
      .get(path)
      .set("Cookie", "sid=raw");
  }

  it("lists running ui plugins for a USER, ordered by id, with versioned urls", async () => {
    const res = await get("/api/v1/plugins/ui");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [
        {
          pluginId: "alpha",
          version: "0.0.1",
          script: "/api/v1/plugins/alpha/ui.js?v=0.0.1",
          style: null,
        },
        {
          pluginId: "hello",
          version: "0.0.1",
          script: "/api/v1/plugins/hello/ui.js?v=0.0.1",
          style: "/api/v1/plugins/hello/ui.css?v=0.0.1",
        },
      ],
    });
  });

  it("omits a stopped plugin", async () => {
    running.delete("hello");
    const res = await get("/api/v1/plugins/ui");
    expect((res.body as { data: { pluginId: string }[] }).data.map((p) => p.pluginId)).toEqual([
      "alpha",
    ]);
  });

  it("omits plugins without ui true or without dist/ui.js", async () => {
    const res = await get("/api/v1/plugins/ui");
    const ids = (res.body as { data: { pluginId: string }[] }).data.map((p) => p.pluginId);
    expect(ids).not.toContain("plain");
    expect(ids).not.toContain("noscript");
  });

  it("rejects an anonymous listing with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await request(app.getHttpServer() as never).get("/api/v1/plugins/ui");
    expect(res.status).toBe(401);
  });

  it.each(["USER", "ADMIN"])("lists registered room types for a %s", async (role) => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role,
      sessionId: "s1",
    });
    roomTypes.register("hello", "board");

    const res = await get("/api/v1/plugins/room-types");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [{ pluginId: "hello", type: "board" }] });
  });

  it("omits the room types of a stopped plugin", async () => {
    roomTypes.register("hello", "board");
    roomTypes.register("alpha", "wiki");

    await host.stop("hello");
    const res = await get("/api/v1/plugins/room-types");

    expect(res.body).toEqual({ data: [{ pluginId: "alpha", type: "wiki" }] });
  });

  it("rejects an anonymous room type listing with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await request(app.getHttpServer() as never).get("/api/v1/plugins/room-types");
    expect(res.status).toBe(401);
  });

  it("serves ui.js and ui.css with content types and no-cache", async () => {
    const js = await get("/api/v1/plugins/hello/ui.js?v=0.0.1");
    expect(js.status).toBe(200);
    expect(js.headers["content-type"]).toContain("javascript");
    expect(js.headers["cache-control"]).toBe("no-cache");
    expect(js.text).toBe(SCRIPT);

    const css = await get("/api/v1/plugins/hello/ui.css");
    expect(css.status).toBe(200);
    expect(css.headers["content-type"]).toContain("text/css");
    expect(css.text).toBe(STYLE);
  });

  it("returns 404 PLUGIN_NOT_FOUND for a stopped plugin", async () => {
    running.delete("hello");
    const res = await get("/api/v1/plugins/hello/ui.js");
    expect(res.status).toBe(404);
    expect((res.body as { code: string }).code).toBe(ErrorCode.PLUGIN_NOT_FOUND);
  });

  it("returns 404 for missing css, a plugin without ui, and an unknown plugin", async () => {
    for (const path of [
      "/api/v1/plugins/alpha/ui.css",
      "/api/v1/plugins/plain/ui.js",
      "/api/v1/plugins/ghost/ui.js",
    ]) {
      const res = await get(path);
      expect(res.status).toBe(404);
      expect((res.body as { code: string }).code).toBe(ErrorCode.PLUGIN_NOT_FOUND);
    }
  });

  it("rejects anonymous asset requests with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await request(app.getHttpServer() as never).get("/api/v1/plugins/hello/ui.js");
    expect(res.status).toBe(401);
  });

  it("does not expose other plugin files", async () => {
    for (const path of ["/api/v1/plugins/hello/index.js", "/api/v1/plugins/hello/plugin.json"]) {
      const res = await get(path);
      expect(res.status).toBeGreaterThanOrEqual(404);
      expect(res.text).not.toContain("export default {}");
      expect(res.text).not.toContain('"version"');
    }
  });
});
