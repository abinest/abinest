import { ErrorCode } from "@abinest/contracts";
import { Controller, Get, type INestApplication, VersioningType } from "@nestjs/common";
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
import { VerificationController } from "../../src/auth/verification.controller";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { mockDeriveKey } from "../config/mock-derive-key";

const SECRET = "x".repeat(32);

@Controller("probe")
class ProbeController {
  @Get()
  read(): { ok: true } {
    return { ok: true };
  }
}

describe("pending email verification gate", () => {
  let app: INestApplication;

  const sessions = {
    authenticate: jest.fn(),
    revoke: jest.fn(),
    absoluteMaxAgeMs: () => 86_400_000,
  };
  const auth = {
    me: jest.fn(),
    updateProfile: jest.fn(),
    logout: jest.fn(),
    confirmEmailVerification: jest.fn(),
    resendEmailVerification: jest.fn(),
  };
  const config = { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] };

  const session = (emailVerificationPending: boolean, passwordExpired = false) => ({
    sessionId: "s1",
    userId: "u1",
    email: "ali@acme.com",
    role: "USER",
    passwordExpired,
    emailVerificationPending,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, VerificationController, ProbeController],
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
    sessions.authenticate.mockResolvedValue(session(true));
    auth.me.mockResolvedValue({ id: "u1" });
    auth.confirmEmailVerification.mockResolvedValue({ id: "u1", emailVerified: true });
    auth.resendEmailVerification.mockResolvedValue(undefined);
    auth.logout.mockResolvedValue(undefined);
  });

  function send(method: "get" | "post" | "patch", path: string, body?: object) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  it("blocks an endpoint that is not marked and keeps the sid cookie", async () => {
    const res = await send("get", "/probe").expect(403);

    expect(res.body).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("blocks profile writes", async () => {
    const res = await send("patch", "/auth/me", { name: "Ali" }).expect(403);

    expect(res.body).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  it("lets the user read themselves", async () => {
    await send("get", "/auth/me").expect(200);

    expect(auth.me).toHaveBeenCalledWith("u1");
  });

  it("lets the user confirm a code and returns the user", async () => {
    const res = await send("post", "/verification/email/confirm", { code: "123456" }).expect(200);

    expect(auth.confirmEmailVerification).toHaveBeenCalledWith("u1", "123456");
    expect(res.body).toMatchObject({ emailVerified: true });
  });

  it("rejects a malformed code before the service runs", async () => {
    await send("post", "/verification/email/confirm", { code: "12345" }).expect(422);

    expect(auth.confirmEmailVerification).not.toHaveBeenCalled();
  });

  it("translates a wrong code to 422 EMAIL_CODE_INVALID", async () => {
    auth.confirmEmailVerification.mockRejectedValue(new AppException(ErrorCode.EMAIL_CODE_INVALID));

    const res = await send("post", "/verification/email/confirm", { code: "123456" }).expect(422);

    expect(res.body).toMatchObject({ code: "EMAIL_CODE_INVALID" });
  });

  it("answers a capped confirmation with 429 and Retry-After", async () => {
    auth.confirmEmailVerification.mockRejectedValue(
      new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds: 86_399.4 }),
    );

    const res = await send("post", "/verification/email/confirm", { code: "123456" }).expect(429);

    expect(res.body).toMatchObject({ code: ErrorCode.RATE_LIMITED });
    expect(res.headers["retry-after"]).toBe("86400");
  });

  it("lets the user ask for a new code", async () => {
    await send("post", "/verification/email/resend").expect(204);

    expect(auth.resendEmailVerification).toHaveBeenCalledWith("u1");
  });

  it("answers 429 when the previous code is younger than a minute", async () => {
    auth.resendEmailVerification.mockRejectedValue(new AppException(ErrorCode.RATE_LIMITED));

    const res = await send("post", "/verification/email/resend").expect(429);

    expect(res.body).toMatchObject({ code: "RATE_LIMITED" });
  });

  it("answers 502 when the SMTP server refuses the message", async () => {
    auth.resendEmailVerification.mockRejectedValue(new AppException(ErrorCode.MAIL_SEND_FAILED));

    const res = await send("post", "/verification/email/resend").expect(502);

    expect(res.body).toMatchObject({ code: "MAIL_SEND_FAILED" });
  });

  it("answers 409 when verification is not required", async () => {
    sessions.authenticate.mockResolvedValue(session(false));
    auth.confirmEmailVerification.mockRejectedValue(
      new AppException(ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED),
    );

    const res = await send("post", "/verification/email/confirm", { code: "123456" }).expect(409);

    expect(res.body).toMatchObject({ code: "EMAIL_VERIFICATION_NOT_REQUIRED" });
  });

  it("keeps sign out working without a session check", async () => {
    await send("post", "/auth/logout").expect(204);

    expect(auth.logout).toHaveBeenCalledWith("raw");
    expect(sessions.authenticate).not.toHaveBeenCalled();
  });

  it("answers EMAIL_NOT_VERIFIED when the password is also expired", async () => {
    sessions.authenticate.mockResolvedValue(session(true, true));

    const res = await send("get", "/probe").expect(403);

    expect(res.body).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
  });

  it("answers AUTH_PASSWORD_EXPIRED once the email is verified", async () => {
    sessions.authenticate.mockResolvedValue(session(false, true));

    const res = await send("get", "/probe").expect(403);

    expect(res.body).toMatchObject({ code: "AUTH_PASSWORD_EXPIRED" });
  });

  it("serves every endpoint when verification is not pending", async () => {
    sessions.authenticate.mockResolvedValue(session(false));

    await send("get", "/probe").expect(200);
    await send("patch", "/auth/me", { name: "Ali" }).expect(200);
  });

  it("still answers 401 for a revoked session", async () => {
    sessions.authenticate.mockRejectedValue(new AppException(ErrorCode.UNAUTHORIZED));

    await send("get", "/probe").expect(401);
  });
});
