import { ErrorCode } from "@abinest/contracts";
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
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { MailService } from "../../src/mail/mail.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SystemSettingsController } from "../../src/system/system-settings.controller";
import { SYSTEM_CORE_VERSION } from "../../src/system/update-check.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

const SECRET = "x".repeat(32);
const ADMIN = { userId: "admin", email: "admin@example.com", role: "ADMIN", sessionId: "s1" };
const USER = { userId: "u1", email: "ada@example.com", role: "USER", sessionId: "s2" };

describe("system settings HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const appConfig: Record<string, unknown> = {
    isProduction: false,
    deriveKey: mockDeriveKey(SECRET),
    corsOrigins: [],
    nodeEnv: "production",
    storageDriver: "fs",
    redisUrl: undefined,
    realtimeRedisEnabled: false,
    callsConfigured: false,
  };
  const upsert = jest.fn(async () => ({}));
  const mail = { sendTemplate: jest.fn(async () => undefined) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SystemSettingsController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AppConfigService, useValue: appConfig },
        { provide: SessionService, useValue: sessions },
        {
          provide: PrismaService,
          useValue: { systemSetting: { findMany: async () => [], upsert } },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: MailService, useValue: mail },
        { provide: SYSTEM_CORE_VERSION, useValue: "1.2.3" },
        SettingsCipher,
        SystemSettingsService,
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
    jest.clearAllMocks();
  });

  function server() {
    return request(app.getHttpServer() as never);
  }

  function post(path: string) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return server().post(path).set("Cookie", `sid=raw; csrf=${csrf}`).set("X-CSRF-Token", csrf);
  }

  function patch(path: string) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return server().patch(path).set("Cookie", `sid=raw; csrf=${csrf}`).set("X-CSRF-Token", csrf);
  }

  it("rejects an anonymous caller with 401", async () => {
    sessions.authenticate.mockResolvedValue(null);

    expect((await server().get("/api/v1/system/settings")).status).toBe(401);
  });

  it("rejects a regular user with 403 on read and write", async () => {
    sessions.authenticate.mockResolvedValue(USER);

    const read = await server().get("/api/v1/system/settings").set("Cookie", "sid=raw");
    expect(read.status).toBe(403);

    const write = await patch("/api/v1/system/settings/general").send({ appName: "Acme" });
    expect(write.status).toBe(403);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("returns settings, secret states and the runtime block to an admin", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await server().get("/api/v1/system/settings").set("Cookie", "sid=raw");

    expect(res.status).toBe(200);
    const body = res.body as {
      settings: { mail: { password: unknown } };
      runtime: { version: string; notificationBackend: string; storageDriver: string };
    };
    expect(body.settings.mail.password).toEqual({ state: "unset" });
    expect(body).not.toHaveProperty("secretsWritable");
    expect(body.runtime.version).toBe("1.2.3");
    expect(body.runtime.notificationBackend).toBe("in-process");
    expect(body.runtime).not.toHaveProperty("notificationsEnabled");
    expect(body.runtime.storageDriver).toBe("fs");
    expect(body.runtime).not.toHaveProperty("storageEnabled");
  });

  it("saves a secret with only the required environment", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch("/api/v1/system/settings/mail").send({ password: "hunter2-long" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ password: { state: "set" } });
  });

  it("reports the s3 storage driver", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);
    appConfig.storageDriver = "s3";

    const res = await server().get("/api/v1/system/settings").set("Cookie", "sid=raw");
    appConfig.storageDriver = "fs";

    const body = res.body as { runtime: { storageDriver: string } };
    expect(body.runtime.storageDriver).toBe("s3");
    expect(body.runtime).not.toHaveProperty("storageEnabled");
  });

  it("reports whether calls are configured and exposes no LiveKit value", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);
    appConfig.callsConfigured = true;

    const res = await server().get("/api/v1/system/settings").set("Cookie", "sid=raw");
    appConfig.callsConfigured = false;

    const body = res.body as { runtime: { callsConfigured: boolean } };
    expect(body.runtime.callsConfigured).toBe(true);
    expect(JSON.stringify(res.body).toLowerCase()).not.toContain("livekit");
  });

  it.each([
    ["calls", { enabled: false }],
    ["diagnostics", { logLevel: "debug" }],
    ["diagnostics", { logLevel: null }],
  ])("patches %s with %j", async (group, body) => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch(`/api/v1/system/settings/${group}`).send(body);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(body);
  });

  it("reports the redis backend when REDIS_URL is set", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);
    appConfig.redisUrl = "redis://localhost:6379";

    const res = await server().get("/api/v1/system/settings").set("Cookie", "sid=raw");
    appConfig.redisUrl = undefined;

    const body = res.body as { runtime: { notificationBackend: string } };
    expect(body.runtime.notificationBackend).toBe("redis");
  });

  it("patches a group for an admin", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch("/api/v1/system/settings/security").send({ sessionIdleHours: 8 });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      sessionTtlDays: 7,
      sessionIdleHours: 8,
      emailVerificationRequired: false,
      passwordMinLength: 8,
      passwordRequireUppercase: false,
      passwordRequireLowercase: false,
      passwordRequireDigit: false,
      passwordRequireSymbol: false,
      passwordHistoryCount: 5,
      passwordExpiryDays: 90,
      maxFailedLogins: 5,
      lockoutMinutes: 15,
      maxFailedLoginsPerIp: 50,
      maxRegistrationsPerIp: 5,
      maxFailedPasswordChanges: 5,
    });
  });

  it("patches the password fields and keeps the rest of the group", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch("/api/v1/system/settings/security").send({
      passwordRequireDigit: true,
      passwordExpiryDays: null,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      passwordMinLength: 8,
      passwordRequireDigit: true,
      passwordHistoryCount: 5,
      passwordExpiryDays: null,
    });
  });

  it.each(["auth", "passwordPolicy"])("answers 404 for the removed %s group", async (group) => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch(`/api/v1/system/settings/${group}`).send({ sessionIdleHours: 8 });

    expect(res.status).toBe(404);
  });

  it.each([
    ["an empty body", "general", {}],
    ["a minimum length below the fixed limit", "security", { passwordMinLength: 7 }],
    ["a history count above 24", "security", { passwordHistoryCount: 25 }],
    ["a zero expiry", "security", { passwordExpiryDays: 0 }],
    ["too few failed sign-ins", "security", { maxFailedLogins: 2 }],
    ["a block above 30 minutes", "security", { lockoutMinutes: 31 }],
    ["a per-address limit below 20", "security", { maxFailedLoginsPerIp: 19 }],
    ["a null registration limit", "security", { maxRegistrationsPerIp: null }],
    ["an unknown field", "updates", { interval: 5 }],
    ["the silent log level", "diagnostics", { logLevel: "silent" }],
  ])("answers 422 for %s", async (_label, group, body) => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch(`/api/v1/system/settings/${group}`).send(body);

    expect(res.status).toBe(422);
    expect((res.body as { code?: string }).code).toBe(ErrorCode.VALIDATION_FAILED);
  });

  it("answers 404 for an unknown group", async () => {
    sessions.authenticate.mockResolvedValue(ADMIN);

    const res = await patch("/api/v1/system/settings/theme").send({ a: 1 });

    expect(res.status).toBe(404);
    expect((res.body as { code?: string }).code).toBe(ErrorCode.NOT_FOUND);
  });

  describe("POST /system/settings/mail/test", () => {
    it("sends the fixed test message to the caller only and answers 204", async () => {
      sessions.authenticate.mockResolvedValue(ADMIN);

      const res = await post("/api/v1/system/settings/mail/test").send({ to: "x@evil.example" });

      expect(res.status).toBe(204);
      expect(mail.sendTemplate).toHaveBeenCalledWith({
        to: "admin@example.com",
        template: "system-test",
        vars: {},
      });
    });

    it("answers 422 MAIL_DISABLED while mail is off", async () => {
      sessions.authenticate.mockResolvedValue(ADMIN);
      mail.sendTemplate.mockRejectedValueOnce(new AppException(ErrorCode.MAIL_DISABLED));

      const res = await post("/api/v1/system/settings/mail/test");

      expect(res.status).toBe(422);
      expect((res.body as { code?: string }).code).toBe(ErrorCode.MAIL_DISABLED);
    });

    it("answers 502 MAIL_SEND_FAILED without leaking the cause", async () => {
      sessions.authenticate.mockResolvedValue(ADMIN);
      mail.sendTemplate.mockRejectedValueOnce(
        new AppException(ErrorCode.MAIL_SEND_FAILED, {
          detail: "Failed to send email.",
          cause: new Error("535 auth failed for mailer:hunter2-long"),
        }),
      );

      const res = await post("/api/v1/system/settings/mail/test");

      expect(res.status).toBe(502);
      expect((res.body as { code?: string }).code).toBe(ErrorCode.MAIL_SEND_FAILED);
      expect(JSON.stringify(res.body)).not.toContain("hunter2-long");
    });

    it("rejects a regular user with 403 and sends nothing", async () => {
      sessions.authenticate.mockResolvedValue(USER);

      const res = await post("/api/v1/system/settings/mail/test");

      expect(res.status).toBe(403);
      expect(mail.sendTemplate).not.toHaveBeenCalled();
    });
  });
});
