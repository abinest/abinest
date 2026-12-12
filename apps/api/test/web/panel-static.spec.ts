import fs, { type ReadStream } from "node:fs";
import { get, type Server } from "node:http";
import { type AddressInfo } from "node:net";

import { PROBLEM_JSON_CONTENT_TYPE } from "@abinest/contracts";
import { type INestApplication, Logger } from "@nestjs/common";
import request from "supertest";

import {
  ASSET_JS,
  ASSET_PATH,
  createPanelApp,
  createPanelDir,
  INDEX_HTML,
  removePanelDir,
} from "./panel-app";

const IMMUTABLE = "public, max-age=31536000, immutable";

describe("panel serving", () => {
  let dir: string;
  let app: INestApplication;
  let log: jest.SpyInstance;

  beforeAll(async () => {
    log = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    dir = createPanelDir();
    app = await createPanelApp(dir);
  });

  afterAll(async () => {
    await app.close();
    removePanelDir(dir);
    jest.restoreAllMocks();
  });

  function http() {
    return request(app.getHttpServer() as never);
  }

  function expectNotPanel(text: string | undefined) {
    expect(text ?? "").not.toContain("<title>panel</title>");
  }

  it("logs that the panel is served", () => {
    expect(log).toHaveBeenCalledWith(`Serving the panel from ${dir}`);
  });

  it("answers the root with the HTML document without a session", async () => {
    const response = await http().get("/").expect(200);

    expect(response.headers["content-type"]).toBe("text/html;charset=utf-8");
    expect(response.text).toBe(INDEX_HTML);
  });

  it.each([
    ["/favicon.svg", "image/svg+xml"],
    ["/favicon.ico", "image/x-icon"],
    ["/apple-touch-icon.png", "image/png"],
    ["/sounds/bell.mp3", "audio/mpeg"],
  ])("serves %s with its content type", async (path, contentType) => {
    const response = await http().get(path).expect(200);

    expect(response.headers["content-type"]).toBe(contentType);
  });

  it("answers a HEAD request", async () => {
    const response = await http().head("/projects").expect(200);

    expect(response.headers["content-length"]).toBe(String(Buffer.byteLength(INDEX_HTML)));
  });

  it.each([
    "/rooms/r1/messages/m1",
    "/apiary",
    "/assetsx",
    "/livekit-guide",
    "/projects/v1.2",
    "/join/a.b?x=1",
    "/%E0%A4%A",
  ])("falls back to the HTML document for %s", async (path) => {
    const response = await http().get(path).expect(200);

    expect(response.text).toBe(INDEX_HTML);
  });

  it("keeps an unknown API route a 404 problem", async () => {
    const response = await http().get("/api/v1/does-not-exist").expect(404);

    expect(response.headers["content-type"]).toContain(PROBLEM_JSON_CONTENT_TYPE);
    expect(response.body).toMatchObject({ status: 404, instance: "/api/v1/does-not-exist" });
  });

  it("leaves API routes working", async () => {
    await http().get("/api/v1/probe").expect(200, { ok: true });
  });

  it.each([
    "/api",
    "/API/v1/does-not-exist",
    "/socket.io",
    "/socket.io/nope",
    "/livekit",
    "/LiveKit/rtc",
    "/%61pi/v1/does-not-exist",
    "/assets",
    "/assets/",
    "/assets/index-old.js",
    "/Assets/index-old.js",
    "/%61ssets/index-old.js",
    "/assets/nested/page",
  ])("never answers %s with the HTML document", async (path) => {
    const response = await http().get(path).expect(404);

    expectNotPanel(response.text);
    expect(response.headers["cache-control"]).toBeUndefined();
  });

  it.each(["post", "put", "patch", "delete"] as const)(
    "never answers a %s request with the HTML document",
    async (method) => {
      const response = await http()[method]("/rooms/r1").expect(404);

      expectNotPanel(response.text);
    },
  );

  it("does not serve files outside the panel directory", async () => {
    const response = await http().get("/%2e%2e/%2e%2e/etc/hosts").expect(200);

    expect(response.text).toBe(INDEX_HTML);
  });

  it("caches a fingerprinted asset for a year as immutable", async () => {
    const response = await http().get(ASSET_PATH).expect(200);

    expect(response.headers["cache-control"]).toBe(IMMUTABLE);
    expect(response.headers["content-type"]).toContain("javascript");
    expect(response.text).toBe(ASSET_JS);
  });

  it.each(["/", "/index.html", "/projects", "/favicon.svg", "/sounds/bell.mp3"])(
    "revalidates %s",
    async (path) => {
      const response = await http().get(path).expect(200);

      expect(response.headers["cache-control"]).toBe("no-cache");
      expect(response.headers.etag).toEqual(expect.any(String));
    },
  );

  it("answers 304 to an unchanged validator", async () => {
    const first = await http().get("/").expect(200);

    await http()
      .get("/")
      .set("If-None-Match", first.headers.etag as string)
      .expect(304);
  });
});

describe("panel serving to a client that disconnects", () => {
  let dir: string;
  let app: INestApplication;

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    // Larger than the socket buffers, so the download cannot finish before the abort.
    dir = createPanelDir({ "assets/large.js": Buffer.alloc(8 * 1024 * 1024) });
    app = await createPanelApp(dir);
    await app.listen(0);
  });

  afterAll(async () => {
    await app.close();
    removePanelDir(dir);
    jest.restoreAllMocks();
  });

  it("closes the file when the download is abandoned", async () => {
    const createReadStream = jest.spyOn(fs, "createReadStream");
    const { port } = (app.getHttpServer() as Server).address() as AddressInfo;

    await new Promise<void>((resolve) => {
      const download = get({ port, path: "/assets/large.js" }, (response) => {
        response.once("data", () => {
          download.destroy();
          resolve();
        });
      });
    });

    const file = createReadStream.mock.results[0]?.value as ReadStream;
    if (!file.closed) {
      await new Promise<void>((resolve) => file.once("close", () => resolve()));
    }
    expect(file.destroyed).toBe(true);
  });
});

describe("panel serving without a build", () => {
  let dir: string;
  let app: INestApplication;
  let log: jest.SpyInstance;

  beforeAll(async () => {
    log = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    dir = createPanelDir();
    removePanelDir(dir);
    app = await createPanelApp(dir);
  });

  afterAll(async () => {
    await app.close();
    jest.restoreAllMocks();
  });

  it("starts, logs why, and serves no panel file", async () => {
    expect(log).toHaveBeenCalledWith(`No panel build in ${dir}; the panel is not served`);

    await request(app.getHttpServer() as never)
      .get("/")
      .expect(404);
    await request(app.getHttpServer() as never)
      .get("/api/v1/probe")
      .expect(200);
  });
});
