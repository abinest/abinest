import { ErrorCode } from "@abinest/contracts";
import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { AuthController } from "../../src/auth/auth.controller";
import { AuthService } from "../../src/auth/auth.service";
import { createCsrfToken } from "../../src/auth/csrf";
import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { mockDeriveKey } from "../config/mock-derive-key";

const SECRET = "x".repeat(32);

describe("password reset HTTP", () => {
  let app: INestApplication;

  const sessions = { authenticate: jest.fn(), absoluteMaxAgeMs: () => 86_400_000 };
  const auth = { requestPasswordReset: jest.fn(), confirmPasswordReset: jest.fn() };
  const config = { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AppConfigService, useValue: config },
        { provide: SessionService, useValue: sessions },
        { provide: AuthService, useValue: auth },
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
    auth.requestPasswordReset.mockResolvedValue(undefined);
    auth.confirmPasswordReset.mockResolvedValue(undefined);
  });

  function send(path: string, body: object) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      .post(`/api/v1/auth/password/reset/${path}`)
      .set("Cookie", `csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  const confirmBody = { email: "ali@acme.com", code: "123456", newPassword: "new-password-9" };

  it("takes a reset request without a session and answers 204 with no cookie", async () => {
    const res = await send("request", { email: "ali@acme.com" }).expect(204);

    expect(auth.requestPasswordReset).toHaveBeenCalledWith("ali@acme.com");
    expect(sessions.authenticate).not.toHaveBeenCalled();
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects a malformed address before the service runs", async () => {
    await send("request", { email: "ali" }).expect(422);

    expect(auth.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("answers 422 MAIL_DISABLED while mail is off", async () => {
    auth.requestPasswordReset.mockRejectedValue(new AppException(ErrorCode.MAIL_DISABLED));

    const res = await send("request", { email: "ali@acme.com" }).expect(422);

    expect(res.body).toMatchObject({ code: "MAIL_DISABLED" });
  });

  it("confirms a reset without a session and sets no cookie", async () => {
    const res = await send("confirm", confirmBody).expect(204);

    expect(auth.confirmPasswordReset).toHaveBeenCalledWith(confirmBody);
    expect(sessions.authenticate).not.toHaveBeenCalled();
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it.each([
    ["a short code", { ...confirmBody, code: "12345" }],
    ["a non-numeric code", { ...confirmBody, code: "12345a" }],
    ["a short password", { ...confirmBody, newPassword: "short" }],
    ["a missing address", { code: "123456", newPassword: "new-password-9" }],
  ])("rejects %s before the service runs", async (_name, body) => {
    await send("confirm", body).expect(422);

    expect(auth.confirmPasswordReset).not.toHaveBeenCalled();
  });

  it.each([
    [ErrorCode.EMAIL_CODE_INVALID, 422],
    [ErrorCode.PASSWORD_POLICY_VIOLATION, 422],
    [ErrorCode.MAIL_DISABLED, 422],
  ])("translates %s to its status", async (code, status) => {
    auth.confirmPasswordReset.mockRejectedValue(new AppException(code));

    const res = await send("confirm", confirmBody).expect(status);

    expect(res.body).toMatchObject({ code });
  });

  it("answers a capped confirmation with 429 and Retry-After", async () => {
    auth.confirmPasswordReset.mockRejectedValue(
      new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds: 86_399.4 }),
    );

    const res = await send("confirm", confirmBody).expect(429);

    expect(res.body).toMatchObject({ code: ErrorCode.RATE_LIMITED });
    expect(res.headers["retry-after"]).toBe("86400");
  });

  it("requires the CSRF token like every other write", async () => {
    await request(app.getHttpServer() as never)
      .post("/api/v1/auth/password/reset/request")
      .send({ email: "ali@acme.com" })
      .expect(403);

    expect(auth.requestPasswordReset).not.toHaveBeenCalled();
  });
});
