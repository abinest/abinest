import { type AuthUser } from "@abinest/contracts";
import { createPinoOptions, REDACT_CENSOR } from "@abinest/logger";
import { Controller, Get, Global, type INestApplication, Logger, Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import { Logger as NestPinoLogger } from "nestjs-pino";
import { __resetOutOfContextForTests } from "nestjs-pino/PinoLogger";
import pino, { type Level } from "pino";
import request from "supertest";

import { AppConfigService } from "../../src/config/app-config.service";
import { LoggerAppModule } from "../../src/logger/logger.module";
import { ROOT_LOGGER } from "../../src/logger/root-logger.module";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SystemSettingsModule } from "../../src/system-settings/system-settings.module";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const admin: AuthUser = { userId: "admin-1", email: "admin@example.com", role: "ADMIN" };

@Controller()
class ProbeController {
  private readonly logger = new Logger("Probe");

  @Get("probe")
  probe(): void {
    this.logger.debug("request debug");
    this.logger.warn("request warn");
    this.logger.error({ password: "hunter2-long" }, "request error");
  }
}

describe("API log level", () => {
  let app: INestApplication | undefined;
  let lines: Record<string, unknown>[] = [];

  async function boot(environment: Level | "silent", stored?: string): Promise<void> {
    const config = {
      logLevel: environment,
      nodeEnv: "production",
      isProduction: true,
      deriveKey: mockDeriveKey("x".repeat(32)),
    };
    const prisma = {
      systemSetting: {
        findMany: async () => (stored ? [{ key: "diagnostics", value: { logLevel: stored } }] : []),
        upsert: async () => ({}),
      },
    };

    @Global()
    @Module({
      providers: [
        { provide: AppConfigService, useValue: config },
        { provide: PrismaService, useValue: prisma },
      ],
      exports: [AppConfigService, PrismaService],
    })
    class TestInfraModule {}

    // `nestjs-pino` keeps its out-of-request logger for the whole process.
    __resetOutOfContextForTests();
    const moduleRef = await Test.createTestingModule({
      imports: [
        EventEmitterModule.forRoot(),
        TestInfraModule,
        LoggerAppModule,
        SystemSettingsModule,
      ],
      controllers: [ProbeController],
    })
      .overrideProvider(ROOT_LOGGER)
      .useValue(
        pino(createPinoOptions({ name: "api", level: environment, environment: "production" }), {
          write: (line: string) => lines.push(JSON.parse(line) as Record<string, unknown>),
        }),
      )
      .compile();
    app = moduleRef.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(NestPinoLogger));
    await app.init();
  }

  async function setLevel(logLevel: string | null): Promise<void> {
    await app!.get(SystemSettingsService).patch("diagnostics", { logLevel }, admin);
  }

  async function written(): Promise<string[]> {
    lines = [];
    await request(app!.getHttpServer() as never)
      .get("/probe")
      .expect(200);
    const job = new Logger("Job");
    job.debug("job debug");
    job.warn("job warn");
    job.error("job error");
    return lines
      .map((line) => String(line.msg))
      .filter((message) => /^(request|job) /.test(message));
  }

  const all = [
    "request debug",
    "request warn",
    "request error",
    "job debug",
    "job warn",
    "job error",
  ];
  const fromWarn = all.filter((message) => !message.endsWith("debug"));
  const errorsOnly = ["request error", "job error"];

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("raises and restores the level of lines inside and outside requests", async () => {
    await boot("warn");
    expect(await written()).toEqual(fromWarn);

    await setLevel("debug");
    expect(await written()).toEqual(all);

    await setLevel(null);
    expect(await written()).toEqual(fromWarn);
  });

  it("applies a stored level from startup", async () => {
    await boot("warn", "debug");

    expect(await written()).toEqual(all);
  });

  it("overrides a silent environment and goes back to it", async () => {
    await boot("silent");
    expect(await written()).toEqual([]);

    await setLevel("error");
    expect(await written()).toEqual(errorsOnly);

    await setLevel(null);
    expect(await written()).toEqual([]);
  });

  it("ignores writes to other groups", async () => {
    await boot("warn");

    await app!.get(SystemSettingsService).patch("general", { appName: "Acme" }, admin);

    expect(await written()).toEqual(fromWarn);
  });

  it("keeps redaction and the trace id on request lines after a change", async () => {
    await boot("info");
    await setLevel("debug");
    lines = [];

    await request(app!.getHttpServer() as never)
      .get("/probe")
      .set("x-request-id", "trace-1")
      .expect(200);

    expect(lines.find((line) => line.msg === "request debug")).toMatchObject({
      traceId: "trace-1",
      service: "api",
      level: "debug",
    });
    expect(lines.find((line) => line.msg === "request error")).toMatchObject({
      password: REDACT_CENSOR,
    });
  });
});
