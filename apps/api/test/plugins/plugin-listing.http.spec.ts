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
import { registryIndexSchema } from "../../src/plugins/dto/registry-index.schema";
import { PLUGIN_HOST_VERSIONS } from "../../src/plugins/host-versions";
import { PluginListingFiles } from "../../src/plugins/plugin-listing-files";
import { PluginListingController } from "../../src/plugins/plugin-listing.controller";
import { PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { PrismaService } from "../../src/prisma/prisma.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const SECRET = "x".repeat(32);
const KIB = 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const WEBP = Buffer.from("RIFF\0\0\0\0WEBPVP8 ", "latin1");
const folder = "listing/hello";

const listing = {
  version: "0.2.0",
  icon: `${folder}/icon.png`,
  screenshots: [`${folder}/screenshots/01.png`, `${folder}/screenshots/02.webp`],
  changelog: `${folder}/CHANGELOG.md`,
};

function indexWith(entry: unknown) {
  return registryIndexSchema.parse({
    formatVersion: 1,
    plugins: { hello: { repository: "abinest/hello", releases: [], listing: entry } },
  });
}

describe("plugin listing files HTTP", () => {
  let app: INestApplication;
  let root: string;
  let pluginsDir: string;
  const sessions = { authenticate: jest.fn() };
  const registry = { getIndex: jest.fn(), readFile: jest.fn() };
  const prisma = { pluginInstall: { findUnique: jest.fn() } };

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "plugin-listing-http-"));
    pluginsDir = join(root, "plugins");
    await mkdir(pluginsDir);
    const moduleRef = await Test.createTestingModule({
      controllers: [PluginListingController],
      providers: [
        PluginListingFiles,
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
        { provide: PluginRegistryClient, useValue: registry },
        { provide: PLUGIN_HOST_VERSIONS, useValue: { core: "0.3.0", sdk: "0.3.0" } },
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
    await rm(root, { recursive: true, force: true });
  });

  beforeEach(() => {
    jest.resetAllMocks();
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });
    registry.getIndex.mockResolvedValue(indexWith(listing));
    registry.readFile.mockResolvedValue(PNG);
  });

  function get(path: string, pluginId = "hello") {
    return request(app.getHttpServer() as never)
      .get(`/api/v1/plugins/${pluginId}/listing/${path}`)
      .set("Cookie", "sid=raw")
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done(null, Buffer.concat(chunks)));
      });
  }

  it("serves the icon with its detected type and safe headers", async () => {
    const res = await get("icon");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("private, max-age=86400");
    expect(res.headers["content-length"]).toBe(String(PNG.length));
    expect(res.body).toEqual(PNG);
    expect(registry.readFile).toHaveBeenCalledWith(`${folder}/icon.png`, 256 * KIB);
  });

  it("serves a screenshot by position, as the type its content has", async () => {
    registry.readFile.mockResolvedValue(WEBP);
    const res = await get("screenshots/1");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/webp");
    expect(registry.readFile).toHaveBeenCalledWith(`${folder}/screenshots/02.webp`, 2048 * KIB);
  });

  it("serves the changelog as plain text that is never rendered", async () => {
    registry.readFile.mockResolvedValue(Buffer.from("# 0.2.0\n<script>alert(1)</script>\n"));
    const res = await get("changelog");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(registry.readFile).toHaveBeenCalledWith(`${folder}/CHANGELOG.md`, 256 * KIB);
  });

  it("takes the path from the index, never from the request", async () => {
    const res = await get("icon?path=../../secrets.png");
    expect(res.status).toBe(200);
    expect(registry.readFile).toHaveBeenCalledTimes(1);
    expect(registry.readFile).toHaveBeenCalledWith(`${folder}/icon.png`, 256 * KIB);
  });

  describe("404", () => {
    const notFound = { code: ErrorCode.NOT_FOUND, status: 404 };

    async function expectNotFound(path: string) {
      const res = await get(path);
      expect(res.status).toBe(404);
      expect(JSON.parse(res.body.toString())).toMatchObject(notFound);
      expect(registry.readFile).not.toHaveBeenCalled();
    }

    it.each(["screenshots/2", "screenshots/-1", "screenshots/01", "screenshots/x"])(
      "for the screenshot position %s",
      (position) => expectNotFound(position),
    );

    it("for a file the listing does not have", async () => {
      registry.getIndex.mockResolvedValue(indexWith({ version: "0.2.0", changelog: "x" }));
      await expectNotFound("icon");
    });

    it("for a plugin without a listing", async () => {
      registry.getIndex.mockResolvedValue(indexWith(undefined));
      await expectNotFound("changelog");
    });

    it("for a plugin the index does not list", async () => {
      registry.getIndex.mockResolvedValue({ formatVersion: 1, plugins: {} });
      await expectNotFound("icon");
    });

    it("for a path outside the plugin's folder", async () => {
      registry.getIndex.mockResolvedValue(
        indexWith({ version: "0.2.0", icon: `${folder}/../../secrets.png` }),
      );
      await expectNotFound("icon");
    });
  });

  it("answers 503 when the index cannot be read", async () => {
    registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
    const res = await get("icon");
    expect(res.status).toBe(503);
    expect(JSON.parse(res.body.toString())).toMatchObject({
      code: ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE,
    });
  });

  describe("502", () => {
    const failed = { code: ErrorCode.PLUGIN_DOWNLOAD_FAILED };

    it("when the file cannot be downloaded or is over the size limit", async () => {
      registry.readFile.mockRejectedValue(new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED));
      for (const path of ["icon", "screenshots/0", "changelog"]) {
        const res = await get(path);
        expect(res.status).toBe(502);
        expect(JSON.parse(res.body.toString())).toMatchObject(failed);
      }
    });

    it.each(["icon", "screenshots/0"])(
      "when the %s holds SVG, without sending it",
      async (path) => {
        registry.readFile.mockResolvedValue(
          Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
        );
        const res = await get(path);
        expect(res.status).toBe(502);
        expect(res.body.toString()).not.toContain("<svg");
        expect(JSON.parse(res.body.toString())).toMatchObject(failed);
      },
    );
  });

  describe("of a local plugin", () => {
    const failed = { code: ErrorCode.PLUGIN_DOWNLOAD_FAILED };
    const notFound = { code: ErrorCode.NOT_FOUND, status: 404 };

    beforeEach(async () => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ source: "LOCAL" });
      registry.getIndex.mockRejectedValue(new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE));
      await rm(join(pluginsDir, "hello"), { recursive: true, force: true });
      await mkdir(join(pluginsDir, "hello", "screenshots"), { recursive: true });
    });

    function put(path: string, content: Buffer | string) {
      return writeFile(join(pluginsDir, "hello", path), content);
    }

    it("serves the icon from its folder without asking the registry", async () => {
      await put("icon.png", PNG);
      const res = await get("icon");
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("image/png");
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["cache-control"]).toBe("private, no-cache");
      expect(res.body).toEqual(PNG);
      expect(registry.getIndex).not.toHaveBeenCalled();
      expect(registry.readFile).not.toHaveBeenCalled();
      expect(prisma.pluginInstall.findUnique).toHaveBeenCalledWith({
        where: { pluginId: "hello" },
        select: { source: true },
      });
    });

    it("serves a screenshot by position and the changelog as plain text", async () => {
      await put("screenshots/01.png", PNG);
      await put("screenshots/02.webp", WEBP);
      await put("CHANGELOG.md", "# 0.1.0\n");
      const screenshot = await get("screenshots/1");
      expect(screenshot.status).toBe(200);
      expect(screenshot.headers["content-type"]).toBe("image/webp");
      const changelog = await get("changelog");
      expect(changelog.status).toBe(200);
      expect(changelog.headers["content-type"]).toBe("text/plain; charset=utf-8");
      expect(changelog.headers["cache-control"]).toBe("private, no-cache");
    });

    it.each(["icon", "screenshots/0", "changelog"])(
      "answers 404 for a missing %s",
      async (path) => {
        const res = await get(path);
        expect(res.status).toBe(404);
        expect(JSON.parse(res.body.toString())).toMatchObject(notFound);
        expect(registry.getIndex).not.toHaveBeenCalled();
      },
    );

    it("answers 502 when icon.png holds SVG, without sending it", async () => {
      await put("icon.png", "<svg xmlns='http://www.w3.org/2000/svg'/>");
      const res = await get("icon");
      expect(res.status).toBe(502);
      expect(res.body.toString()).not.toContain("<svg");
      expect(JSON.parse(res.body.toString())).toMatchObject(failed);
    });

    it("answers 502 for a screenshot over 2 MiB", async () => {
      await put("screenshots/01.png", Buffer.concat([PNG, Buffer.alloc(2048 * KIB)]));
      const res = await get("screenshots/0");
      expect(res.status).toBe(502);
      expect(JSON.parse(res.body.toString())).toMatchObject(failed);
    });

    it("answers 502 for a changelog over 256 KiB", async () => {
      await put("CHANGELOG.md", Buffer.alloc(256 * KIB + 1, "a"));
      const res = await get("changelog");
      expect(res.status).toBe(502);
      expect(JSON.parse(res.body.toString())).toMatchObject(failed);
    });
  });

  describe("of an id that is not an installed local plugin", () => {
    beforeEach(async () => {
      registry.getIndex.mockResolvedValue({ formatVersion: 1, plugins: {} });
      await mkdir(join(root, "secrets"), { recursive: true });
      await writeFile(join(root, "secrets", "icon.png"), PNG);
    });

    it.each(["..%2Fsecrets", "..", "nope"])("answers 404 for %s", async (pluginId) => {
      const res = await get("icon", pluginId);
      expect(res.status).toBe(404);
      expect(JSON.parse(res.body.toString())).toMatchObject({ code: ErrorCode.NOT_FOUND });
      expect(res.body.toString()).not.toContain("PNG");
      expect(registry.readFile).not.toHaveBeenCalled();
    });

    it.each(["..%2Fsecrets", ".."])("does not read outside the folder for %s", async (pluginId) => {
      prisma.pluginInstall.findUnique.mockResolvedValue({ source: "LOCAL" });
      const res = await get("icon", pluginId);
      expect(res.status).toBe(404);
      expect(res.body.toString()).not.toContain("PNG");
    });
  });

  it("forbids a USER", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u2",
      email: "bob@example.com",
      role: "USER",
      sessionId: "s2",
    });
    const res = await get("icon");
    expect(res.status).toBe(403);
    expect(JSON.parse(res.body.toString())).toMatchObject({
      code: ErrorCode.AUTH_INSUFFICIENT_ROLE,
    });
    expect(registry.getIndex).not.toHaveBeenCalled();
  });

  it("rejects a missing session with 401", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));
    const res = await request(app.getHttpServer() as never).get(
      "/api/v1/plugins/hello/listing/icon",
    );
    expect(res.status).toBe(401);
    expect(registry.getIndex).not.toHaveBeenCalled();
  });
});
