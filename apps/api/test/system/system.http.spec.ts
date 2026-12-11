import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { SystemController } from "../../src/system/system.controller";
import { UpdateCheckService } from "../../src/system/update-check.service";
import { mockDeriveKey } from "../config/mock-derive-key";

const status = {
  status: "available",
  current: "1.3.2",
  latest: "1.4.0",
  releaseUrl: "https://github.com/abinest/abinest/releases/tag/1.4.0",
  checkedAt: "2026-11-25T08:00:00.000Z",
};

describe("system HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const updates = { getStatus: jest.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SystemController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: {
            isProduction: false,
            deriveKey: mockDeriveKey("x".repeat(32)),
            corsOrigins: [],
          },
        },
        { provide: SessionService, useValue: sessions },
        { provide: UpdateCheckService, useValue: updates },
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
    updates.getStatus.mockResolvedValue(status);
  });

  function getUpdate() {
    return request(app.getHttpServer() as never).get("/api/v1/system/update");
  }

  it("rejects an anonymous caller with 401", async () => {
    sessions.authenticate.mockResolvedValue(null);

    const res = await getUpdate();

    expect(res.status).toBe(401);
    expect(updates.getStatus).not.toHaveBeenCalled();
  });

  it("rejects a regular user with 403 and makes no lookup", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "u1",
      email: "ada@example.com",
      role: "USER",
      sessionId: "s1",
    });

    const res = await getUpdate().set("Cookie", "sid=raw");

    expect(res.status).toBe(403);
    expect((res.body as { code?: string }).code).toBe(ErrorCode.AUTH_INSUFFICIENT_ROLE);
    expect(updates.getStatus).not.toHaveBeenCalled();
  });

  it("returns the update status to an admin", async () => {
    sessions.authenticate.mockResolvedValue({
      userId: "admin",
      email: "admin@example.com",
      role: "ADMIN",
      sessionId: "s1",
    });

    const res = await getUpdate().set("Cookie", "sid=raw");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(status);
    expect(updates.getStatus).toHaveBeenCalledTimes(1);
  });
});
