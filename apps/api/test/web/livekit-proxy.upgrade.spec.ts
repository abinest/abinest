import { createServer, type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import { type Socket } from "node:net";

import { Logger } from "@nestjs/common";

import { LiveKitSignalingProxy } from "../../src/web/livekit-proxy";

import {
  closedPort,
  connectRaw,
  type FakeLiveKit,
  listen,
  type RawConnection,
  startFakeLiveKit,
  trackConnections,
  upgradeRequest,
} from "./fake-livekit";

const SWITCHING = [
  "HTTP/1.1 101 Switching Protocols",
  "Connection: Upgrade",
  "Upgrade: websocket",
  "Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=",
  "Set-Cookie: sid=stolen",
  "",
  "",
].join("\r\n");

interface UpstreamConnection {
  url: string | undefined;
  headers: IncomingHttpHeaders;
  socket: Socket;
  closed: Promise<void>;
  received(): string;
}

type UpgradeAnswer = (socket: Socket) => void;

const timeoutMs = 150;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function eventually(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 200 && !condition(); attempt += 1) {
    await delay(5);
  }
  expect(condition()).toBe(true);
}

describe("LiveKit signaling proxy upgrades", () => {
  const config = { callsConfigured: true, liveKit: { url: "" } };
  let upstream: FakeLiveKit;
  let port: number;
  let closeProxy: () => Promise<void>;
  let connections: UpstreamConnection[];
  let clients: RawConnection[];
  let answer: UpgradeAnswer;
  let logs: unknown[][];

  beforeAll(async () => {
    upstream = await startFakeLiveKit();
    upstream.server.on("upgrade", (req: IncomingMessage, socket: Socket, head: Buffer) => {
      let data = head.toString("latin1");
      // Node refuses setEncoding on a socket that belongs to an HTTP server.
      socket.on("data", (chunk: Buffer) => {
        data += chunk.toString("latin1");
      });
      socket.on("error", () => undefined);
      connections.push({
        url: req.url,
        headers: req.headers,
        socket,
        closed: new Promise((resolve) => socket.once("close", () => resolve())),
        received: () => data,
      });
      // A net server keeps a half-open socket; LiveKit closes its side when the peer does.
      socket.on("end", () => socket.end());
      answer(socket);
    });

    const proxy = new LiveKitSignalingProxy(config, timeoutMs);
    const server = createServer();
    server.on("upgrade", (req, socket, head) => proxy.handleUpgrade(req, socket, head));
    closeProxy = trackConnections(server);
    port = await listen(server);
  });

  afterAll(async () => {
    await closeProxy();
    await upstream.close();
  });

  beforeEach(() => {
    config.callsConfigured = true;
    config.liveKit = { url: `ws://127.0.0.1:${upstream.port}` };
    connections = [];
    clients = [];
    answer = (socket) => socket.write(SWITCHING);
    logs = [];
    for (const level of ["log", "warn", "error", "debug", "verbose"] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
    }
  });

  afterEach(() => {
    clients.forEach((client) => client.socket.destroy());
    connections.forEach((connection) => connection.socket.destroy());
    jest.restoreAllMocks();
  });

  function open(path: string, headers: string[] = [], early = ""): RawConnection {
    const client = connectRaw(port);
    clients.push(client);
    client.socket.write(upgradeRequest(path, headers) + early);
    return client;
  }

  async function established(): Promise<{ client: RawConnection; server: UpstreamConnection }> {
    const client = open("/livekit/rtc/v1?access_token=t");
    await client.until("\r\n\r\n");
    return { client, server: connections[0]! };
  }

  it("upgrades through to LiveKit with the path and query", async () => {
    const { client, server } = await established();

    expect(server.url).toBe("/rtc/v1?access_token=t");
    expect(server.headers).toMatchObject({
      host: `127.0.0.1:${upstream.port}`,
      connection: "Upgrade",
      upgrade: "websocket",
      "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==",
      "x-forwarded-for": "127.0.0.1",
    });
    expect(client.received()).toContain("HTTP/1.1 101 Switching Protocols\r\n");
    expect(client.received()).toContain("Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=\r\n");
    expect(client.received()).toContain("Upgrade: websocket\r\n");
  });

  it("keeps cookies on both sides to itself and forwards Authorization", async () => {
    const client = open("/livekit/rtc", [
      "Cookie: sid=session; csrf=token",
      "Authorization: Bearer join-token",
    ]);
    await client.until("\r\n\r\n");

    expect(connections[0]!.headers.cookie).toBeUndefined();
    expect(connections[0]!.headers.authorization).toBe("Bearer join-token");
    expect(client.received().toLowerCase()).not.toContain("set-cookie");
  });

  it("passes bytes in both directions", async () => {
    const { client, server } = await established();

    client.socket.write("from-client-1;\x00\xff", "latin1");
    server.socket.write("from-server-1;\x00\xff", "latin1");
    await client.until("from-server-1;\x00\xff");
    await eventually(() => server.received().includes("from-client-1;\x00\xff"));

    client.socket.write("from-client-2");
    server.socket.write("from-server-2");
    await client.until("from-server-2");
    await eventually(() => server.received().endsWith("from-client-2"));
  });

  it("delivers the bytes that arrived together with each side's handshake", async () => {
    answer = (socket) => socket.write(`${SWITCHING}early-from-server`);

    const client = open("/livekit/rtc", [], "early-from-client");

    await client.until("early-from-server");
    await eventually(() => connections[0]!.received() === "early-from-client");
  });

  it("relays a refusal and closes the connection", async () => {
    answer = (socket) => {
      socket.write(
        [
          "HTTP/1.1 401 Unauthorized",
          "Content-Type: text/plain",
          "Transfer-Encoding: chunked",
          "Set-Cookie: sid=stolen",
          "",
          "d",
          "invalid token",
          "0",
          "",
          "",
        ].join("\r\n"),
      );
    };

    const client = open("/livekit/rtc?access_token=t");
    await client.closed;

    const [head, body] = client.received().split("\r\n\r\n");
    expect(head).toMatch(/^HTTP\/1\.1 401 Unauthorized\r\n/);
    expect(head).toContain("Content-Type: text/plain");
    expect(head).toContain("Connection: close");
    expect(head.toLowerCase()).not.toContain("set-cookie");
    expect(head.toLowerCase()).not.toContain("transfer-encoding");
    expect(body).toBe("invalid token");
  });

  it("answers 502 when LiveKit is down and logs only the code", async () => {
    config.liveKit = { url: `ws://127.0.0.1:${await closedPort()}` };

    const client = open("/livekit/rtc?access_token=query-secret", [
      "Authorization: Bearer header-secret",
    ]);
    await client.closed;

    expect(client.received()).toMatch(/^HTTP\/1\.1 502 Bad Gateway\r\n/);
    expect(logs).toEqual([["LiveKit signaling failed: ECONNREFUSED"]]);
  });

  it("answers 502 when LiveKit does not answer the upgrade in time", async () => {
    answer = () => undefined;

    const client = open("/livekit/rtc");
    await client.closed;

    expect(client.received()).toMatch(/^HTTP\/1\.1 502 Bad Gateway\r\n/);
    expect(logs).toEqual([["LiveKit signaling failed: ETIMEDOUT"]]);
    await connections[0]!.closed;
  });

  it.each([
    "/livekit/twirp/livekit.RoomService/ListRooms",
    "/livekit/rtc/%2e%2e/twirp",
    "/livekit/",
  ])("refuses an upgrade for %s with 404 without asking LiveKit", async (path) => {
    const client = open(path);
    await client.closed;

    expect(client.received()).toMatch(/^HTTP\/1\.1 404 Not Found\r\n/);
    expect(connections).toEqual([]);
  });

  it("refuses every upgrade with 404 while calls are disabled", async () => {
    config.callsConfigured = false;

    const client = open("/livekit/rtc");
    await client.closed;

    expect(client.received()).toMatch(/^HTTP\/1\.1 404 Not Found\r\n/);
    expect(connections).toEqual([]);
  });

  it.each([
    ["ends", (socket: Socket) => socket.end()],
    ["is dropped", (socket: Socket) => socket.destroy()],
    ["is reset", (socket: Socket) => socket.resetAndDestroy()],
  ])("closes LiveKit's side when the client's connection %s", async (_label, close) => {
    const { client, server } = await established();

    close(client.socket);

    await server.closed;
    await client.closed;
  });

  it.each([
    ["ends", (socket: Socket) => socket.end("goodbye")],
    ["is dropped", (socket: Socket) => socket.destroy()],
    ["is reset", (socket: Socket) => socket.resetAndDestroy()],
  ])("closes the client's side when LiveKit's connection %s", async (label, close) => {
    const { client, server } = await established();

    close(server.socket);

    await client.closed;
    if (label === "ends") {
      expect(client.received()).toContain("goodbye");
    }
  });

  it("stops asking LiveKit when the client is reset before the answer", async () => {
    answer = () => undefined;
    const client = open("/livekit/rtc");
    await eventually(() => connections.length === 1);

    client.socket.resetAndDestroy();

    await connections[0]!.closed;
    await delay(timeoutMs * 2);
    expect(logs).toEqual([]);
  });

  it("keeps a quiet connection open past the answer timeout", async () => {
    const { client, server } = await established();

    await delay(timeoutMs * 3);
    server.socket.write("still-open");
    client.socket.write("still-here");

    await client.until("still-open");
    await eventually(() => server.received().endsWith("still-here"));
  });
});
