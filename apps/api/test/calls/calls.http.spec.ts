import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { CallsController } from "../../src/calls/calls.controller";
import { CallsService } from "../../src/calls/calls.service";
import { LIVEKIT_CLIENT } from "../../src/calls/livekit.client";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { NotificationService } from "../../src/notification/notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));
// The real service pulls in ESM-only mail dependencies that this suite does not load.
jest.mock("../../src/notification/notification.service", () => ({
  NotificationService: class NotificationService {},
}));

describe("calls HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const prisma = { call: { findMany: jest.fn() } };
  const config = {
    callsConfigured: true,
    isProduction: false,
    jwtAccessSecret: "x".repeat(32),
    corsOrigins: [],
  };

  const callsSetting = { enabled: true };
  const settings = { get: () => callsSetting };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [CallsController],
      providers: [
        CallsService,
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: AppConfigService, useValue: config },
        { provide: SystemSettingsService, useValue: settings },
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: prisma },
        { provide: LIVEKIT_CLIENT, useValue: {} },
        { provide: RealtimePublisher, useValue: {} },
        { provide: NotificationService, useValue: {} },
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
    config.callsConfigured = true;
    callsSetting.enabled = true;
    prisma.call.findMany.mockResolvedValue([]);
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
  });

  function get(path: string) {
    return request(app.getHttpServer() as never)
      .get(`/api/v1/${path}`)
      .set("Cookie", "sid=raw");
  }

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false],
  ])("with configured=%s and switch=%s reports enabled=%s", async (configured, on, enabled) => {
    config.callsConfigured = configured;
    callsSetting.enabled = on;

    const response = await get("calls/config").expect(200);

    expect(response.body).toEqual({ enabled });
  });

  it("keeps reading live calls while switched off", async () => {
    callsSetting.enabled = false;

    await get("calls/live").expect(200);

    expect(prisma.call.findMany).toHaveBeenCalledTimes(1);
  });

  it("asks only for the caller's own live participations", async () => {
    const response = await get("calls/live").expect(200);

    expect(response.body).toEqual({ calls: [] });
    expect(prisma.call.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { in: ["RINGING", "ACTIVE"] },
          participants: { some: { userId: "u1", state: { in: ["RINGING", "JOINED"] } } },
        },
      }),
    );
  });

  it("returns an empty live list without reading calls while not configured", async () => {
    config.callsConfigured = false;

    const response = await get("calls/live").expect(200);

    expect(response.body).toEqual({ calls: [] });
    expect(prisma.call.findMany).not.toHaveBeenCalled();
  });

  describe("start", () => {
    const started = { call: { id: "c1" }, connection: { token: "t" } };

    function start(body: object) {
      return request(app.getHttpServer() as never)
        .post("/api/v1/rooms/r1/calls")
        .set("Cookie", "sid=raw")
        .send(body);
    }

    it("responds 201 for an empty body", async () => {
      const spy = jest
        .spyOn(app.get(CallsService), "start")
        .mockResolvedValueOnce(started as never);

      const response = await start({}).expect(201);

      expect(response.body).toEqual(started);
      expect(spy).toHaveBeenCalledWith("u1", "r1");
      spy.mockRestore();
    });

    it("rejects any body field with VALIDATION_FAILED", async () => {
      const spy = jest.spyOn(app.get(CallsService), "start");

      const response = await start({ video: true }).expect(422);

      expect(response.body).toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it("responds 409 CALLS_DISABLED while not configured", async () => {
      config.callsConfigured = false;

      const response = await start({}).expect(409);

      expect(response.body).toMatchObject({ code: ErrorCode.CALLS_DISABLED });
    });

    it("responds 409 CALLS_DISABLED while switched off", async () => {
      callsSetting.enabled = false;

      const response = await start({}).expect(409);

      expect(response.body).toMatchObject({ code: ErrorCode.CALLS_DISABLED });
    });
  });

  describe("accept", () => {
    function accept(body: object) {
      return request(app.getHttpServer() as never)
        .post("/api/v1/calls/c1/accept")
        .set("Cookie", "sid=raw")
        .send(body);
    }

    it.each([{}, { endActive: true }])("responds 200 for body %j", async (body) => {
      const spy = jest.spyOn(app.get(CallsService), "accept").mockResolvedValueOnce({} as never);

      await accept(body).expect(200);

      expect(spy).toHaveBeenCalledWith("u1", "c1", body);
      spy.mockRestore();
    });

    it.each([{ endActive: "true" }, { userId: "u2" }])("rejects body %j", async (body) => {
      const spy = jest.spyOn(app.get(CallsService), "accept");

      const response = await accept(body).expect(422);

      expect(response.body).toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it("responds 409 CALLS_DISABLED while disabled", async () => {
      config.callsConfigured = false;

      const response = await accept({}).expect(409);

      expect(response.body).toMatchObject({ code: ErrorCode.CALLS_DISABLED });
    });
  });

  describe.each([
    ["decline", "decline"],
    ["hangup", "hangUp"],
  ] as const)("%s", (path, method) => {
    function post() {
      return request(app.getHttpServer() as never)
        .post(`/api/v1/calls/c1/${path}`)
        .set("Cookie", "sid=raw");
    }

    it("responds 200 without a body", async () => {
      const spy = jest.spyOn(app.get(CallsService), method).mockResolvedValueOnce({} as never);

      await post().expect(200);

      expect(spy).toHaveBeenCalledWith("u1", "c1");
      spy.mockRestore();
    });

    it("responds 409 CALLS_DISABLED while disabled", async () => {
      config.callsConfigured = false;

      const response = await post().expect(409);

      expect(response.body).toMatchObject({ code: ErrorCode.CALLS_DISABLED });
    });
  });

  it.each(["calls/config", "calls/live"])("rejects GET %s without a session", async (path) => {
    sessions.authenticate.mockRejectedValue(
      new AppException(ErrorCode.AUTH_UNAUTHENTICATED, { status: 401 }),
    );

    await request(app.getHttpServer() as never)
      .get(`/api/v1/${path}`)
      .expect(401);

    expect(prisma.call.findMany).not.toHaveBeenCalled();
  });
});
