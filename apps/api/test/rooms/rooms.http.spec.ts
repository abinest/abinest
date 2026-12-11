import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { RoomsController } from "../../src/rooms/rooms.controller";
import { RoomsService } from "../../src/rooms/rooms.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("rooms HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const rooms = { renameGroup: jest.fn(), directory: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RoomsController],
      providers: [
        { provide: APP_GUARD, useClass: SessionGuard },
        {
          provide: AppConfigService,
          useValue: {
            isProduction: false,
            deriveKey: mockDeriveKey("x".repeat(32)),
            corsOrigins: [],
          },
        },
        { provide: SessionService, useValue: sessions },
        { provide: RoomsService, useValue: rooms },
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
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });
    rooms.renameGroup.mockResolvedValue({ id: "group-1" });
  });

  function rename(body: object) {
    return request(app.getHttpServer() as never)
      .patch("/api/v1/rooms/group-1")
      .set("Cookie", "sid=raw")
      .send(body);
  }

  function directory(query: string) {
    return request(app.getHttpServer() as never)
      .get(`/api/v1/directory${query}`)
      .set("Cookie", "sid=raw");
  }

  it.each([
    ["", false],
    ["?includeHidden=false", false],
    ["?includeHidden=true", true],
  ])("reads the directory query %j", async (query, includeHidden) => {
    rooms.directory.mockResolvedValue({ projects: [], directRooms: [] });

    const res = await directory(query);

    expect(res.status).toBe(200);
    expect(rooms.directory).toHaveBeenCalledWith("u1", { includeHidden });
  });

  it("rejects an invalid includeHidden with 422", async () => {
    const res = await directory("?includeHidden=yes");

    expect(res.status).toBe(422);
    expect((res.body as { code?: string }).code).toBe(ErrorCode.VALIDATION_FAILED);
    expect(rooms.directory).not.toHaveBeenCalled();
  });

  it("passes the normalized name to the service", async () => {
    const res = await rename({ name: "  " });

    expect(res.status).toBe(200);
    expect(rooms.renameGroup).toHaveBeenCalledWith("u1", "group-1", { name: null });
  });

  it.each([{ name: "Release", slug: "x" }, { name: "Release", kind: "GROUP" }, {}])(
    "rejects %j with 422",
    async (body) => {
      const res = await rename(body);

      expect(res.status).toBe(422);
      expect((res.body as { code?: string }).code).toBe(ErrorCode.VALIDATION_FAILED);
      expect(rooms.renameGroup).not.toHaveBeenCalled();
    },
  );
});
