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

describe("expired password gate", () => {
  let app: INestApplication;

  const sessions = {
    authenticate: jest.fn(),
    revoke: jest.fn(),
    absoluteMaxAgeMs: () => 86_400_000,
  };
  const auth = {
    me: jest.fn(),
    updateProfile: jest.fn(),
    changePassword: jest.fn(),
    logout: jest.fn(),
  };
  const config = { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] };

  const session = (passwordExpired: boolean) => ({
    sessionId: "s1",
    userId: "u1",
    email: "ali@acme.com",
    role: "USER",
    passwordExpired,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, ProbeController],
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
    jest.clearAllMocks();
    sessions.authenticate.mockResolvedValue(session(true));
    auth.me.mockResolvedValue({ id: "u1" });
    auth.changePassword.mockResolvedValue(undefined);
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

    expect(res.body).toMatchObject({ code: "AUTH_PASSWORD_EXPIRED" });
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("blocks profile writes", async () => {
    const res = await send("patch", "/auth/me", { name: "Ali" }).expect(403);

    expect(res.body).toMatchObject({ code: "AUTH_PASSWORD_EXPIRED" });
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  it("lets the user read themselves", async () => {
    await send("get", "/auth/me").expect(200);

    expect(auth.me).toHaveBeenCalledWith("u1");
  });

  it("lets the user change the password", async () => {
    await send("post", "/auth/password/change", {
      currentPassword: "old-password",
      newPassword: "new-password-1",
    }).expect(204);

    expect(auth.changePassword).toHaveBeenCalledTimes(1);
  });

  it("keeps sign out working without a session check", async () => {
    await send("post", "/auth/logout").expect(204);

    expect(auth.logout).toHaveBeenCalledWith("raw");
    expect(sessions.authenticate).not.toHaveBeenCalled();
  });

  it("serves every endpoint once the password is not expired", async () => {
    sessions.authenticate.mockResolvedValue(session(false));

    await send("get", "/probe").expect(200);
    await send("patch", "/auth/me", { name: "Ali" }).expect(200);
  });

  it("still answers 401 for a revoked session", async () => {
    sessions.authenticate.mockRejectedValue(Object.assign(new Error("revoked"), {}));

    await send("get", "/probe").expect(401);
  });
});
