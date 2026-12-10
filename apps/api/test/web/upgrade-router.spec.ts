import { type Server } from "node:http";
import { type Socket } from "node:net";

import { type INestApplication, Logger } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";

import { SessionService } from "../../src/auth/session.service";
import { AppConfigService } from "../../src/config/app-config.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { PluginChannelAccess } from "../../src/realtime/plugin-channel-access";
import { PresenceService } from "../../src/realtime/presence.service";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsGateway } from "../../src/realtime/rooms.gateway";
import { registerWebEdge } from "../../src/web/web-edge";

import {
  connectRaw,
  type FakeLiveKit,
  listen,
  type RawConnection,
  startFakeLiveKit,
  trackConnections,
  upgradeRequest,
} from "./fake-livekit";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const REALTIME_PATH = "/socket.io/?EIO=4&transport=websocket";

/** A masked text frame, as a WebSocket client must send; the zero mask leaves the text readable. */
function textFrame(text: string): Buffer {
  return Buffer.concat([Buffer.from([0x81, 0x80 | text.length, 0, 0, 0, 0]), Buffer.from(text)]);
}

describe("upgrade routing beside the realtime gateway", () => {
  const config = { panelDir: "/nonexistent", callsConfigured: true, liveKit: { url: "" } };
  const sessions = {
    onSessionsRevoked: jest.fn(),
    authenticate: jest.fn().mockRejectedValue(new Error("no session")),
  };
  let upstream: FakeLiveKit;
  let app: INestApplication;
  let port: number;
  let closeServer: () => Promise<void>;
  let clients: RawConnection[];

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    upstream = await startFakeLiveKit();
    upstream.server.on("upgrade", (_req, socket: Socket) => {
      socket.on("error", () => undefined);
      // Longer than the second after which Socket.IO ends an upgrade it does not own.
      setTimeout(() => {
        socket.write(
          "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
        );
      }, 2_000);
    });
    config.liveKit = { url: `ws://127.0.0.1:${upstream.port}` };

    const moduleRef = await Test.createTestingModule({
      providers: [
        RoomsGateway,
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: {} },
        { provide: RealtimePublisher, useValue: new RealtimePublisher() },
        { provide: PresenceService, useValue: { bind: jest.fn() } },
        { provide: PluginChannelAccess, useValue: new PluginChannelAccess() },
        { provide: AppConfigService, useValue: { realtimeRedisEnabled: false } },
      ],
    }).compile();
    const nest = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    registerWebEdge(nest, config);
    app = nest;
    await app.init();
    const server = app.getHttpServer() as Server;
    closeServer = trackConnections(server);
    port = await listen(server);
  });

  afterAll(async () => {
    await closeServer();
    await app.close();
    await upstream.close();
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    clients = [];
  });

  afterEach(() => {
    clients.forEach((client) => client.socket.destroy());
  });

  function open(path: string): RawConnection {
    const client = connectRaw(port);
    clients.push(client);
    client.socket.write(upgradeRequest(path));
    return client;
  }

  it("still connects the realtime endpoint and its namespace", async () => {
    const client = open(REALTIME_PATH);

    await expect(client.until('0{"sid"')).resolves.toMatch(/^HTTP\/1\.1 101 /);
    client.socket.write(textFrame("40/rooms,"));
    await client.until("40/rooms,{");

    // The gateway disconnects a client without a session, which shows it received this one.
    await client.until("41/rooms,");
    expect(sessions.authenticate).toHaveBeenCalledTimes(1);
  });

  it("lets a signaling upgrade succeed when LiveKit answers after two seconds", async () => {
    const client = open("/livekit/rtc?access_token=t");

    await expect(client.until("\r\n\r\n")).resolves.toMatch(/^HTTP\/1\.1 101 /);
  });

  it.each([
    "/",
    "/anything",
    "/api/v1/probe",
    "/socket.io",
    "/Socket.IO/?EIO=4&transport=websocket",
    "/livekit",
    "/livekit-guide/rtc",
    "/livekit/twirp",
  ])("answers an upgrade on %s with 404 and closes at once", async (path) => {
    const startedAt = Date.now();

    const client = open(path);
    await client.closed;

    expect(client.received()).toMatch(/^HTTP\/1\.1 404 Not Found\r\n/);
    expect(Date.now() - startedAt).toBeLessThan(500);
  });
});
