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
import { mockDeriveKey } from "../config/mock-derive-key";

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
  const prisma = {
    call: { findMany: jest.fn() },
    room: { findUnique: jest.fn() },
    roomParticipant: { findUnique: jest.fn(), findMany: jest.fn() },
    membership: { findUnique: jest.fn() },
    pluginInstall: { findUnique: jest.fn() },
  };
  const config = {
    callsConfigured: true,
    isProduction: false,
    deriveKey: mockDeriveKey("x".repeat(32)),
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

  it("keeps reading live calls while switched off", async () => {
    callsSetting.enabled = false;

    await get("calls/live").expect(200);

    expect(prisma.call.findMany).toHaveBeenCalledTimes(1);
  });

  it("asks for the caller's live participations and their groups' live calls", async () => {
    const response = await get("calls/live").expect(200);

    expect(response.body).toEqual({ calls: [] });
    expect(prisma.call.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: { in: ["RINGING", "ACTIVE"] },
          OR: [
            { participants: { some: { userId: "u1", state: { in: ["RINGING", "JOINED"] } } } },
            { room: { kind: "GROUP", participants: { some: { userId: "u1", leftAt: null } } } },
          ],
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

    it("responds 409 ROOM_KIND_INVALID for a plugin room", async () => {
      prisma.room.findUnique.mockResolvedValue({
        id: "r1",
        kind: "PLUGIN",
        pluginId: "board-plugin",
        workspace: { projectId: "p1" },
      });
      prisma.membership.findUnique.mockResolvedValue({ role: "MEMBER" });
      prisma.pluginInstall.findUnique.mockResolvedValue({ enabled: true });

      const response = await start({}).expect(409);

      expect(response.body).toMatchObject({ code: ErrorCode.ROOM_KIND_INVALID });
      expect(prisma.roomParticipant.findMany).not.toHaveBeenCalled();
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

  describe.each(["accept", "join"] as const)("%s", (method) => {
    function post(body: object) {
      return request(app.getHttpServer() as never)
        .post(`/api/v1/calls/c1/${method}`)
        .set("Cookie", "sid=raw")
        .send(body);
    }

    it.each([{}, { endActive: true }])("responds 200 for body %j", async (body) => {
      const spy = jest.spyOn(app.get(CallsService), method).mockResolvedValueOnce({} as never);

      await post(body).expect(200);

      expect(spy).toHaveBeenCalledWith("u1", "c1", body);
      spy.mockRestore();
    });

    it.each([{ endActive: "true" }, { userId: "u2" }])("rejects body %j", async (body) => {
      const spy = jest.spyOn(app.get(CallsService), method);

      const response = await post(body).expect(422);

      expect(response.body).toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    });

    it("responds 409 CALLS_DISABLED while disabled", async () => {
      config.callsConfigured = false;

      const response = await post({}).expect(409);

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

  it("rejects GET calls/live without a session", async () => {
    sessions.authenticate.mockRejectedValue(
      new AppException(ErrorCode.AUTH_UNAUTHENTICATED, { status: 401 }),
    );

    await request(app.getHttpServer() as never)
      .get("/api/v1/calls/live")
      .expect(401);

    expect(prisma.call.findMany).not.toHaveBeenCalled();
  });
});
