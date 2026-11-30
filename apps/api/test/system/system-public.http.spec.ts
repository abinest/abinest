import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { createCsrfToken } from "../../src/auth/csrf";
import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { MailService } from "../../src/mail/mail.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SystemPublicController } from "../../src/system/system-public.controller";
import { SystemPublicService } from "../../src/system/system-public.service";
import { SystemSettingsController } from "../../src/system/system-settings.controller";
import { SYSTEM_CORE_VERSION } from "../../src/system/update-check.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";

const SECRET = "x".repeat(32);
const ADMIN = { userId: "admin", email: "admin@example.com", role: "ADMIN", sessionId: "s1" };

describe("public settings HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const appConfig = {
    isProduction: false,
    jwtAccessSecret: SECRET,
    corsOrigins: [],
    settingsEncryptionKey: SECRET,
    nodeEnv: "production",
    storageDriver: "fs",
    redisUrl: undefined,
    realtimeRedisEnabled: false,
    callsConfigured: false,
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SystemPublicController, SystemSettingsController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AppConfigService, useValue: appConfig },
        { provide: SessionService, useValue: sessions },
        {
          provide: PrismaService,
          useValue: { systemSetting: { findMany: async () => [], upsert: async () => ({}) } },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: MailService, useValue: {} },
        { provide: SYSTEM_CORE_VERSION, useValue: "1.2.3" },
        SettingsCipher,
        SystemSettingsService,
        SystemPublicService,
      ],
    }).compile();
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
  });

  beforeEach(() => {
    sessions.authenticate.mockReset().mockResolvedValue(null);
    appConfig.callsConfigured = false;
  });

  function server() {
    return request(app.getHttpServer() as never);
  }

  async function patch(group: string, body: object): Promise<void> {
    sessions.authenticate.mockResolvedValue(ADMIN);
    const csrf = createCsrfToken(SECRET);
    await server()
      .patch(`/api/v1/system/settings/${group}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body)
      .expect(200);
  }

  it("answers a caller without a session with the default public settings only", async () => {
    const res = await server().get("/api/v1/system/public").expect(200);

    expect(res.body).toStrictEqual({ appName: "abinest", callsEnabled: false });
  });

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false],
  ])(
    "with configured=%s and switch=%s reports callsEnabled=%s",
    async (configured, on, enabled) => {
      await patch("calls", { enabled: on });
      sessions.authenticate.mockResolvedValue(null);
      appConfig.callsConfigured = configured;

      const res = await server().get("/api/v1/system/public").expect(200);

      expect(res.body).toStrictEqual({ appName: "abinest", callsEnabled: enabled });
    },
  );

  it("gives an admin the same body, even with secrets stored", async () => {
    await patch("mail", { password: "hunter2-long" });
    await patch("plugins", { registryToken: "registry-token-value" });

    const res = await server().get("/api/v1/system/public").set("Cookie", "sid=raw").expect(200);

    expect(res.body).toStrictEqual({ appName: "abinest", callsEnabled: false });
  });

  it("reflects a rename without a restart", async () => {
    await patch("general", { appName: "Acme Chat" });
    sessions.authenticate.mockResolvedValue(null);

    const res = await server().get("/api/v1/system/public").expect(200);

    expect(res.body).toStrictEqual({ appName: "Acme Chat", callsEnabled: false });
  });
});
