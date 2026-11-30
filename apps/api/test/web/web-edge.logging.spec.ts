import { type Server } from "node:http";
import { type Socket } from "node:net";

import { type createPinoOptions } from "@abinest/logger";
import {
  Controller,
  Get,
  Global,
  type INestApplication,
  Logger,
  Module,
  VersioningType,
} from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { Logger as PinoLogger } from "nestjs-pino";

import { AppConfigService } from "../../src/config/app-config.service";
import { LoggerAppModule } from "../../src/logger/logger.module";
import { registerWebEdge } from "../../src/web/web-edge";

import {
  closedPort,
  connectRaw,
  type FakeLiveKit,
  listen,
  rawRequest,
  startFakeLiveKit,
  trackConnections,
  upgradeRequest,
} from "./fake-livekit";

const mockLines: string[] = [];

// Pino writes to the file descriptor directly, so its destination is the only place to listen.
jest.mock("@abinest/logger", () => {
  const actual = jest.requireActual<{ createPinoOptions: typeof createPinoOptions }>(
    "@abinest/logger",
  );
  return {
    ...actual,
    createPinoOptions: (input: Parameters<typeof createPinoOptions>[0]) => ({
      ...actual.createPinoOptions(input),
      stream: { write: (line: string) => mockLines.push(line) },
    }),
  };
});

@Global()
@Module({
  providers: [
    {
      provide: AppConfigService,
      useValue: { logLevel: "trace", nodeEnv: "production", isProduction: true },
    },
  ],
  exports: [AppConfigService],
})
class TestConfigModule {}

@Controller()
class ProbeController {
  @Get("probe")
  probe(): void {
    new Logger("Probe").log("probe handled");
  }
}

describe("web edge logging", () => {
  const config = { panelDir: "/nonexistent", callsConfigured: true, liveKit: { url: "" } };
  const query = "?access_token=query-secret";
  const authorization = "Bearer header-secret";
  let upstream: FakeLiveKit;
  let app: INestApplication;
  let port: number;
  let closeServer: () => Promise<void>;
  let written: string[];

  beforeAll(async () => {
    upstream = await startFakeLiveKit();
    upstream.server.on("upgrade", (_req, socket: Socket) => {
      socket.end(
        "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
      );
    });

    const moduleRef = await Test.createTestingModule({
      imports: [TestConfigModule, LoggerAppModule],
      controllers: [ProbeController],
    }).compile();
    const nest = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    nest.useLogger(nest.get(PinoLogger));
    registerWebEdge(nest, config);
    nest.setGlobalPrefix("api");
    nest.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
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
  });

  beforeEach(() => {
    mockLines.length = 0;
    written = [];
    for (const stream of [process.stdout, process.stderr]) {
      const write = stream.write.bind(stream);
      jest.spyOn(stream, "write").mockImplementation((...args: Parameters<typeof write>) => {
        written.push(String(args[0]));
        return write(...args);
      });
    }
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function output(): string {
    return [...mockLines, ...written].join("");
  }

  async function upgrade(): Promise<string> {
    const client = connectRaw(port);
    client.socket.write(
      upgradeRequest(`/livekit/rtc${query}`, [`Authorization: ${authorization}`]),
    );
    await client.closed;
    return client.received();
  }

  // Without this the assertions below would also pass if nothing was captured.
  it("captures a line that carries the query for a request Nest handles", async () => {
    await rawRequest(port, "/api/v1/probe?access_token=control-value");

    const line = mockLines.find((entry) => entry.includes("probe handled"));
    expect(line).toContain("access_token=control-value");
  });

  it("logs nothing about a proxied request or upgrade that succeeds", async () => {
    config.liveKit = { url: `ws://127.0.0.1:${upstream.port}` };

    await expect(
      rawRequest(port, `/livekit/rtc/validate${query}`, {
        headers: { Authorization: authorization },
      }),
    ).resolves.toMatchObject({ status: 200 });
    await expect(upgrade()).resolves.toMatch(/^HTTP\/1\.1 101 /);

    expect(output()).not.toMatch(/query-secret|header-secret/);
  });

  it("logs a failed request and upgrade without the query or token", async () => {
    config.liveKit = { url: `ws://127.0.0.1:${await closedPort()}` };

    await rawRequest(port, `/livekit/rtc${query}`, { headers: { Authorization: authorization } });
    await upgrade();

    const failures = mockLines.filter((line) =>
      line.includes("LiveKit signaling failed: ECONNREFUSED"),
    );
    expect(failures).toHaveLength(2);
    expect(output()).not.toMatch(/query-secret|header-secret/);
  });

  it.each([`/livekit/twirp${query}`, `/livekit${query}`])(
    "logs nothing about the refused request %s",
    async (path) => {
      await expect(rawRequest(port, path)).resolves.toMatchObject({ status: 404 });

      expect(output()).not.toContain("query-secret");
    },
  );
});
