import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type RequestOptions, type Server } from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSecureContext } from "node:tls";

import { type INestApplication, Logger } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";

import {
  LiveKitSignalingProxy,
  SIGNALING_PREFIX,
  UPSTREAM_TIMEOUT_MS,
} from "../../src/web/livekit-proxy";
import { registerWebEdge } from "../../src/web/web-edge";

import {
  closedPort,
  type FakeLiveKit,
  listen,
  rawRequest,
  startFakeLiveKit,
  trackConnections,
} from "./fake-livekit";

describe("LiveKit signaling proxy over HTTP", () => {
  const config = { panelDir: "/nonexistent", callsConfigured: true, liveKit: { url: "" } };
  let upstream: FakeLiveKit;
  let app: INestApplication;
  let port: number;
  let logs: unknown[][];

  beforeAll(async () => {
    upstream = await startFakeLiveKit();
    const moduleRef = await Test.createTestingModule({}).compile();
    const nest = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    registerWebEdge(nest, config);
    app = nest;
    await app.init();
    port = await listen(app.getHttpServer() as Server);
  });

  afterAll(async () => {
    await app.close();
    await upstream.close();
  });

  beforeEach(() => {
    upstream.reset();
    config.callsConfigured = true;
    config.liveKit = { url: `http://127.0.0.1:${upstream.port}` };
    logs = [];
    for (const level of ["log", "warn", "error", "debug", "verbose"] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("forwarding", () => {
    it("returns LiveKit's status and body for a validation request", async () => {
      upstream.answerWith((_req, res) => {
        res.writeHead(401, { "Content-Type": "text/plain" }).end("invalid token");
      });

      const response = await rawRequest(port, "/livekit/rtc/v1/validate?access_token=t");

      expect(response).toMatchObject({ status: 401, body: "invalid token" });
      expect(upstream.seen).toHaveLength(1);
      expect(upstream.seen[0]).toMatchObject({
        method: "GET",
        url: "/rtc/v1/validate?access_token=t",
      });
    });

    // The paths livekit-client builds from a signaling URL that ends in /livekit.
    it.each(["/rtc", "/rtc/validate", "/rtc/v1", "/rtc/v1/validate", "/rtc/", "/rtc/v2/validate"])(
      "forwards %s",
      async (path) => {
        await expect(rawRequest(port, `/livekit${path}`)).resolves.toMatchObject({ status: 200 });

        expect(upstream.seen.map((request) => request.url)).toEqual([path]);
      },
    );

    it("keeps the query text exactly as sent", async () => {
      const query = "?access_token=a%2Fb+c&join_request=%7B%7D&x=../y&x=2";

      await rawRequest(port, `/livekit/rtc${query}`);

      expect(upstream.seen[0]?.url).toBe(`/rtc${query}`);
    });

    it("checks the path after dot segments are resolved", async () => {
      await rawRequest(port, "/livekit/rtc/v1/../validate");

      expect(upstream.seen[0]?.url).toBe("/rtc/validate");
    });

    it("forwards a request body without a session or CSRF token", async () => {
      const response = await rawRequest(port, "/livekit/rtc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"a":1}',
      });

      expect(response.status).toBe(200);
      expect(upstream.seen[0]).toMatchObject({ method: "POST", body: '{"a":1}' });
    });

    it("keeps the configured target whatever the request says", async () => {
      await rawRequest(port, "/livekit/rtc", {
        headers: { Host: "evil.example", "X-Forwarded-Host": "evil.example" },
      });

      expect(upstream.seen[0]?.headers.host).toBe(`127.0.0.1:${upstream.port}`);
    });
  });

  describe("paths that are not forwarded", () => {
    it.each([
      "/livekit",
      "/livekit/",
      "/livekit?access_token=t",
      "/livekit/twirp/livekit.RoomService/ListRooms",
      "/livekit/rtc/%2e%2e/twirp/livekit.RoomService/ListRooms",
      "/livekit/rtc/%2E./twirp",
      "/livekit/rtc/../twirp",
      "/livekit/rtc\\..\\twirp",
      "/livekit/rtc/..%2ftwirp",
      "/livekit/rtc%2f..%2ftwirp",
      "/livekit/rtc//twirp",
      "/livekit//evil.example/rtc",
      "/livekit/rtcx",
      "/livekit/RTC",
      "/livekit/%72tc",
      "/livekit/rtc/v1.json",
      "/LiveKit/twirp",
    ])("answers %s with 404 without asking LiveKit", async (path) => {
      await expect(rawRequest(port, path)).resolves.toMatchObject({ status: 404, body: "" });

      expect(upstream.seen).toEqual([]);
    });

    it("answers 404 while calls are disabled, without reading the LiveKit config", async () => {
      config.callsConfigured = false;
      Object.defineProperty(config, "liveKit", {
        configurable: true,
        get: () => {
          throw new Error("Voice calls is disabled");
        },
      });

      await expect(rawRequest(port, "/livekit/rtc/validate")).resolves.toMatchObject({
        status: 404,
      });

      expect(upstream.seen).toEqual([]);
      Object.defineProperty(config, "liveKit", { configurable: true, writable: true });
    });
  });

  describe("headers", () => {
    it("sends no cookie to LiveKit and keeps the Authorization header", async () => {
      await rawRequest(port, "/livekit/rtc/validate", {
        headers: { Cookie: "sid=session; csrf=token", Authorization: "Bearer join-token" },
      });

      expect(upstream.seen[0]?.headers.cookie).toBeUndefined();
      expect(upstream.seen[0]?.headers.authorization).toBe("Bearer join-token");
    });

    it("drops the headers named in Connection", async () => {
      await rawRequest(port, "/livekit/rtc", {
        headers: { Connection: "close, X-Hop", "X-Hop": "1", "X-Kept": "2", TE: "trailers" },
      });

      expect(upstream.seen).toHaveLength(1);
      const [{ headers }] = upstream.seen as [(typeof upstream.seen)[number]];
      expect(headers["x-hop"]).toBeUndefined();
      expect(headers.te).toBeUndefined();
      expect(headers["x-kept"]).toBe("2");
    });

    it("appends the peer to X-Forwarded-For and sets X-Forwarded-Proto", async () => {
      await rawRequest(port, "/livekit/rtc");
      await rawRequest(port, "/livekit/rtc", {
        headers: { "X-Forwarded-For": "203.0.113.7", "X-Forwarded-Proto": "https" },
      });

      expect(upstream.seen[0]?.headers).toMatchObject({
        "x-forwarded-for": "127.0.0.1",
        "x-forwarded-proto": "http",
      });
      expect(upstream.seen[1]?.headers).toMatchObject({
        "x-forwarded-for": "203.0.113.7, 127.0.0.1",
        "x-forwarded-proto": "https",
      });
    });

    it("passes no Set-Cookie back and keeps the other response headers", async () => {
      upstream.answerWith((_req, res) => {
        res
          .writeHead(200, { "Set-Cookie": ["sid=stolen; Path=/", "a=b"], "X-LiveKit": "yes" })
          .end("ok");
      });

      const response = await rawRequest(port, "/livekit/rtc/validate");

      expect(response.headers["set-cookie"]).toBeUndefined();
      expect(response.headers["x-livekit"]).toBe("yes");
      expect(response.body).toBe("ok");
    });
  });

  describe("target URL", () => {
    it.each(["http", "ws"])(
      "reaches a %s URL without TLS, behind its base path",
      async (scheme) => {
        config.liveKit = { url: `${scheme}://127.0.0.1:${upstream.port}/lk/` };

        await rawRequest(port, "/livekit/rtc?a=1");

        expect(upstream.seen[0]?.url).toBe("/lk/rtc?a=1");
      },
    );

    it.each(["https", "wss"])(
      "reaches a %s URL over verified TLS under its own host name",
      async (scheme) => {
        const send = jest.spyOn(https, "request").mockImplementation(() => {
          throw Object.assign(new Error("stopped by the test"), { code: "ETEST" });
        });
        config.liveKit = { url: `${scheme}://media.example.com/lk` };

        await expect(rawRequest(port, "/livekit/rtc")).resolves.toMatchObject({ status: 502 });

        const [[options]] = send.mock.calls as unknown as [[RequestOptions & https.RequestOptions]];
        expect(options).toMatchObject({
          protocol: "https:",
          hostname: "media.example.com",
          port: 443,
          path: "/lk/rtc",
        });
        expect(options.headers).not.toHaveProperty("host");
        expect(options).not.toHaveProperty("servername");
        expect(options).not.toHaveProperty("rejectUnauthorized");
      },
    );

    it("names the host to TLS and refuses an untrusted certificate", async () => {
      const dir = mkdtempSync(join(tmpdir(), "abinest-tls-"));
      const [key, cert] = [join(dir, "key.pem"), join(dir, "cert.pem")];
      const options = "req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost";
      execFileSync("openssl", [...options.split(" "), "-keyout", key, "-out", cert], {
        stdio: "ignore",
      });
      const secureContext = createSecureContext({
        key: readFileSync(key),
        cert: readFileSync(cert),
      });
      const serverNames: string[] = [];
      const handled = jest.fn();
      const secure = https.createServer(
        {
          key: readFileSync(key),
          cert: readFileSync(cert),
          SNICallback: (name, done) => {
            serverNames.push(name);
            done(null, secureContext);
          },
        },
        handled,
      );
      const close = trackConnections(secure);
      config.liveKit = { url: `wss://localhost:${await listen(secure)}` };

      await expect(rawRequest(port, "/livekit/rtc")).resolves.toMatchObject({ status: 502 });

      expect(serverNames).toEqual(["localhost"]);
      expect(handled).not.toHaveBeenCalled();
      expect(logs).toContainEqual(["LiveKit signaling failed: DEPTH_ZERO_SELF_SIGNED_CERT"]);
      await close();
      rmSync(dir, { recursive: true, force: true });
    });
  });

  describe("failures", () => {
    it("answers 502 when LiveKit is down and keeps serving", async () => {
      config.liveKit = { url: `http://127.0.0.1:${await closedPort()}` };

      await expect(rawRequest(port, "/livekit/rtc")).resolves.toMatchObject({ status: 502 });

      config.liveKit = { url: `http://127.0.0.1:${upstream.port}` };
      await expect(rawRequest(port, "/livekit/rtc")).resolves.toMatchObject({ status: 200 });
    });

    it("logs the error code and never the token", async () => {
      config.liveKit = { url: `http://127.0.0.1:${await closedPort()}` };

      await rawRequest(port, "/livekit/rtc?access_token=query-secret", {
        headers: { Authorization: "Bearer header-secret" },
      });

      expect(logs).toEqual([["LiveKit signaling failed: ECONNREFUSED"]]);
    });

    it("waits ten seconds by default", () => {
      expect(UPSTREAM_TIMEOUT_MS).toBe(10_000);
    });
  });

  describe("timeout", () => {
    const timeoutMs = 150;
    let server: Server;
    let proxyPort: number;
    let close: () => Promise<void>;

    beforeAll(async () => {
      const proxy = new LiveKitSignalingProxy(config, timeoutMs);
      server = createServer((req, res) => {
        req.url = req.url?.slice(SIGNALING_PREFIX.length);
        proxy.handleRequest(req, res);
      });
      close = trackConnections(server);
      proxyPort = await listen(server);
    });

    afterAll(async () => {
      await close();
    });

    it("answers 502 when LiveKit does not answer in time", async () => {
      upstream.answerWith(() => undefined);

      await expect(rawRequest(proxyPort, "/livekit/rtc")).resolves.toMatchObject({ status: 502 });

      expect(logs).toEqual([["LiveKit signaling failed: ETIMEDOUT"]]);
    });

    it("does not cut a body that is slow after the answer started", async () => {
      upstream.answerWith((_req, res) => {
        res.writeHead(200);
        res.write("first,");
        setTimeout(() => res.end("last"), timeoutMs * 2);
      });

      await expect(rawRequest(proxyPort, "/livekit/rtc")).resolves.toMatchObject({
        status: 200,
        body: "first,last",
      });
    });
  });
});
