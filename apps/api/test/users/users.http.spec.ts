import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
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
import { UsersController } from "../../src/users/users.controller";
import { UsersService } from "../../src/users/users.service";
import { mockDeriveKey } from "../config/mock-derive-key";

const SECRET = "x".repeat(32);

describe("admin users HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn() };
  const users = { verifyEmail: jest.fn(), update: jest.fn() };
  const config = { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] };
  const session = (role: "ADMIN" | "USER") => ({
    sessionId: "s1",
    userId: "u1",
    email: "ali@acme.com",
    role,
    passwordExpired: false,
    emailVerificationPending: false,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AppConfigService, useValue: config },
        { provide: SessionService, useValue: sessions },
        { provide: UsersService, useValue: users },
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
    jest.resetAllMocks();
    sessions.authenticate.mockResolvedValue(session("ADMIN"));
    users.verifyEmail.mockResolvedValue({ id: "u2", emailVerified: true });
  });

  function send(method: "post" | "patch", path: string, body?: object) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  it("lets an admin mark a user as verified", async () => {
    const res = await send("post", "/users/u2/verify-email").expect(200);

    expect(users.verifyEmail).toHaveBeenCalledWith("u2");
    expect(res.body).toMatchObject({ emailVerified: true });
  });

  it("answers 404 USER_NOT_FOUND for an unknown user", async () => {
    users.verifyEmail.mockRejectedValue(new AppException(ErrorCode.USER_NOT_FOUND));

    const res = await send("post", "/users/missing/verify-email").expect(404);

    expect(res.body).toMatchObject({ code: "USER_NOT_FOUND" });
  });

  it("answers 403 AUTH_INSUFFICIENT_ROLE to a regular user", async () => {
    sessions.authenticate.mockResolvedValue(session("USER"));

    const res = await send("post", "/users/u2/verify-email").expect(403);

    expect(res.body).toMatchObject({ code: "AUTH_INSUFFICIENT_ROLE" });
    expect(users.verifyEmail).not.toHaveBeenCalled();
  });

  it("refuses an update that tries to set emailVerified", async () => {
    await send("patch", "/users/u2", { emailVerified: false }).expect(422);
    await send("patch", "/users/u2", { name: "Ali", emailVerified: false }).expect(422);

    expect(users.update).not.toHaveBeenCalled();
  });
});
