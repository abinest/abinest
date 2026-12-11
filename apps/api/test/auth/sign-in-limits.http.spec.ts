import { ErrorCode } from "@abinest/contracts";
import { VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";

import { AuthController } from "../../src/auth/auth.controller";
import { AuthService } from "../../src/auth/auth.service";
import { createCsrfToken } from "../../src/auth/csrf";
import { EmailCodeService } from "../../src/auth/email-code.service";
import { CsrfGuard } from "../../src/auth/guards/csrf.guard";
import { RolesGuard } from "../../src/auth/guards/roles.guard";
import { SessionGuard } from "../../src/auth/guards/session.guard";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { ImageProcessService } from "../../src/image-process/image-process.service";
import { MailService } from "../../src/mail/mail.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { RATE_LIMIT_STORE } from "../../src/rate-limit/rate-limit.constants";
import { STORAGE_SERVICE } from "../../src/storage/storage.constants";
import { SystemSettingsController } from "../../src/system/system-settings.controller";
import { SYSTEM_CORE_VERSION } from "../../src/system/update-check.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const SECRET = "x".repeat(32);
const PASSWORD = "Password-123";
const WRONG = "Password-999";
const EMAIL = "user@example.com";
const IP = "192.0.2.1";
const MINUTE_MS = 60_000;

interface UserRow {
  id: string;
  email: string;
  passwordHash: string;
  role: "USER" | "ADMIN" | "BOT";
}

describe("sign-in limits HTTP", () => {
  let app: NestExpressApplication;
  let time: number;
  let users: UserRow[];

  const userRow = (id: string, email: string, role: UserRow["role"] = "USER") => ({
    id,
    email,
    passwordHash: `hash:${PASSWORD}`,
    role,
    name: null,
    emailVerified: true,
    passwordChangedAt: new Date(),
    avatarUpdatedAt: null,
    availability: "AVAILABLE" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const user = {
    count: jest.fn(async () => users.length),
    findUnique: jest.fn(async ({ where }: { where: { id?: string; email?: string } }) =>
      users.find((row) => row.id === where.id || row.email === where.email),
    ),
    create: jest.fn(async ({ data }: { data: { email: string } }) => {
      const row = userRow(`user-${users.length + 1}`, data.email);
      users.push(row);
      return row;
    }),
    update: jest.fn(),
  };
  const passwordHistory = {
    create: jest.fn(),
    findMany: jest.fn(async () => []),
    deleteMany: jest.fn(),
  };
  const prisma = {
    systemSetting: { findMany: async () => [], upsert: async () => ({}) },
    user,
    passwordHistory,
    $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(prisma),
  };
  const sessions = {
    authenticate: jest.fn(),
    create: jest.fn(),
    revokeOthers: jest.fn(),
    absoluteMaxAgeMs: () => 86_400_000,
  };
  const hasher = {
    hash: jest.fn(async (password: string) => `hash:${password}`),
    verify: jest.fn(
      async (passwordHash: string, password: string) => passwordHash === `hash:${password}`,
    ),
  };

  beforeEach(async () => {
    time = 1_000_000;
    users = [userRow("user-1", EMAIL), userRow("user-2", "other@example.com")];
    jest.clearAllMocks();
    sessions.create.mockResolvedValue({ rawToken: "raw-session" });

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, SystemSettingsController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        {
          provide: AppConfigService,
          useValue: { isProduction: false, deriveKey: mockDeriveKey(SECRET), corsOrigins: [] },
        },
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: prisma },
        { provide: ImageProcessService, useValue: {} },
        { provide: STORAGE_SERVICE, useValue: {} },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: MailService, useValue: {} },
        { provide: EmailCodeService, useValue: {} },
        { provide: SYSTEM_CORE_VERSION, useValue: "1.2.3" },
        { provide: PasswordHasher, useValue: hasher },
        {
          provide: RATE_LIMIT_STORE,
          useFactory: () => new MemoryRateLimitStore({ now: () => time }),
        },
        SettingsCipher,
        SystemSettingsService,
        AuthThrottle,
        AuthService,
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.set("trust proxy", 1);
    app.use(cookieParser());
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());
    // Parallel requests need one listening server; supertest otherwise adds a listener each.
    await app.listen(0);
  });

  afterEach(async () => {
    await app.close();
  });

  function send(method: "post" | "patch", path: string, body: object, ip = IP) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .set("X-Forwarded-For", ip)
      .send(body);
  }

  function signIn(password = PASSWORD, email = EMAIL, ip = IP) {
    return send("post", "/auth/login", { email, password }, ip);
  }

  async function failSignIns(count: number, ip: (index: number) => string = () => IP) {
    for (let index = 0; index < count; index += 1) {
      await signIn(WRONG, EMAIL, ip(index)).expect(401);
    }
  }

  const spread = (index: number) => `198.51.100.${Math.floor(index / 5)}`;

  function signedInAs(userId: string, role: UserRow["role"] = "USER"): void {
    sessions.authenticate.mockResolvedValue({ userId, email: EMAIL, role, sessionId: "s1" });
  }

  async function setSecurity(patch: Record<string, unknown>): Promise<void> {
    signedInAs("admin", "ADMIN");
    await send("patch", "/system/settings/security", patch).expect(200);
  }

  const statusCounts = (responses: { status: number }[]) =>
    responses.reduce<Record<number, number>>(
      (counts, { status }) => ({ ...counts, [status]: (counts[status] ?? 0) + 1 }),
      {},
    );

  describe("sign-in", () => {
    it("blocks the pair at the limit, even with the correct password", async () => {
      await failSignIns(5);
      hasher.verify.mockClear();
      time += 5 * MINUTE_MS;

      const response = await signIn().expect(429);

      expect(response.body).toMatchObject({ code: ErrorCode.RATE_LIMITED });
      expect(response.headers["retry-after"]).toBe("600");
      expect(hasher.verify).not.toHaveBeenCalled();
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("does not extend the block for requests sent while blocked", async () => {
      await failSignIns(5);
      for (let index = 0; index < 10; index += 1) {
        await signIn(WRONG).expect(429);
      }

      time += 15 * MINUTE_MS;

      await signIn().expect(200);
    });

    it.each([
      ["an unknown email", "nobody@example.com"],
      ["a bot account", "bot@example.com"],
    ])("counts %s like any other", async (_label, email) => {
      users.push(userRow("bot", "bot@example.com", "BOT"));
      for (let index = 0; index < 5; index += 1) {
        await signIn(PASSWORD, email).expect(401);
      }

      await signIn(PASSWORD, email).expect(429);
      expect(hasher.verify).not.toHaveBeenCalled();
    });

    it("clears the pair on a successful sign-in", async () => {
      await failSignIns(4);
      await signIn().expect(200);

      await failSignIns(5);
      await signIn().expect(429);
    });

    it("leaves the same account open from another address", async () => {
      await failSignIns(5);

      await signIn(PASSWORD, EMAIL, "192.0.2.2").expect(200);
    });

    it("caps one account across addresses", async () => {
      await failSignIns(100, spread);

      const response = await signIn().expect(429);

      expect(response.headers["retry-after"]).toBe("3600");
    });

    it("does not reset the account cap on success", async () => {
      await failSignIns(99, spread);
      await signIn().expect(200);

      await signIn(WRONG).expect(401);
      await signIn().expect(429);
    });

    it("limits one address across accounts and keeps its count on success", async () => {
      await setSecurity({ maxFailedLoginsPerIp: 20 });
      for (let index = 0; index < 19; index += 1) {
        await signIn(WRONG, `user${index}@example.com`).expect(401);
      }
      await signIn().expect(200);
      await signIn(WRONG, "last@example.com").expect(401);

      await signIn(PASSWORD, "other@example.com").expect(429);
    });

    it("does not count successful sign-ins against the address", async () => {
      await setSecurity({ maxFailedLoginsPerIp: 20 });

      for (let index = 0; index < 30; index += 1) {
        await signIn().expect(200);
      }
    });

    it("verifies no more than the limit when guesses arrive in parallel", async () => {
      const responses = await Promise.all(Array.from({ length: 20 }, () => signIn(WRONG)));

      expect(statusCounts(responses)).toEqual({ 401: 5, 429: 15 });
      expect(hasher.verify).toHaveBeenCalledTimes(5);
    });

    it("counts nothing when the password could not be checked", async () => {
      const busy = new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds: 5 });
      for (let index = 0; index < 10; index += 1) {
        hasher.verify.mockRejectedValueOnce(busy);
        const response = await signIn().expect(429);
        expect(response.headers["retry-after"]).toBe("5");
      }

      await failSignIns(5);
    });

    it("applies a raised limit without a restart", async () => {
      await failSignIns(5);
      await setSecurity({ maxFailedLogins: 10 });

      await signIn().expect(200);
    });
  });

  describe("registration", () => {
    function register(email: string, password = PASSWORD) {
      return send("post", "/auth/register", { email, password });
    }

    it("rejects the registration over the hourly limit without creating a user", async () => {
      for (let index = 0; index < 5; index += 1) {
        await register(`new${index}@example.com`).expect(201);
      }
      user.create.mockClear();
      hasher.hash.mockClear();

      const response = await register("new5@example.com").expect(429);

      expect(response.body).toMatchObject({ code: ErrorCode.RATE_LIMITED });
      expect(response.headers["retry-after"]).toBe("3600");
      expect(user.create).not.toHaveBeenCalled();
      expect(hasher.hash).not.toHaveBeenCalled();
    });

    it("does not count rejected input", async () => {
      await setSecurity({ passwordRequireUppercase: true });
      sessions.authenticate.mockResolvedValue(null);
      for (let index = 0; index < 10; index += 1) {
        await register("new@example.com", "password-123").expect(422);
        await register(EMAIL).expect(409);
      }

      await register("new@example.com").expect(201);
    });

    it("creates no more users than the limit from parallel requests", async () => {
      const responses = await Promise.all(
        Array.from({ length: 10 }, (_, index) => register(`new${index}@example.com`)),
      );

      expect(statusCounts(responses)).toEqual({ 201: 5, 429: 5 });
      expect(user.create).toHaveBeenCalledTimes(5);
    });

    it("counts nothing when the password could not be hashed", async () => {
      const busy = new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds: 5 });
      for (let index = 0; index < 10; index += 1) {
        hasher.hash.mockRejectedValueOnce(busy);
        await register("new@example.com").expect(429);
      }

      await register("new@example.com").expect(201);
    });
  });

  describe("password change", () => {
    const NEW_PASSWORD = "Password-456";

    function change(currentPassword = PASSWORD, newPassword = NEW_PASSWORD) {
      return send("post", "/auth/password/change", { currentPassword, newPassword });
    }

    async function failChanges(count: number): Promise<void> {
      for (let index = 0; index < count; index += 1) {
        await change(WRONG).expect(401);
      }
    }

    beforeEach(() => signedInAs("user-1"));

    it("blocks at the limit, even with the correct current password", async () => {
      await failChanges(5);
      hasher.verify.mockClear();

      const response = await change().expect(429);

      expect(response.body).toMatchObject({ code: ErrorCode.RATE_LIMITED });
      expect(response.headers["retry-after"]).toBe("900");
      expect(hasher.verify).not.toHaveBeenCalled();
      expect(user.update).not.toHaveBeenCalled();
    });

    it("clears the count although the new password is rejected", async () => {
      await setSecurity({ passwordRequireSymbol: true });
      signedInAs("user-1");
      await failChanges(4);
      await change(PASSWORD, "Password456").expect(422);

      await failChanges(5);
      await change().expect(429);
    });

    it("caps attempts per hour although each block has run out", async () => {
      await setSecurity({ maxFailedPasswordChanges: 10, lockoutMinutes: 5 });
      signedInAs("user-1");
      for (let block = 0; block < 10; block += 1) {
        await failChanges(10);
        time += 5 * MINUTE_MS;
      }

      await change().expect(429);
    });

    it("leaves another user unaffected", async () => {
      await failChanges(5);
      signedInAs("user-2");

      await change().expect(204);
    });

    it("is not blocked by the sign-in cap of the account", async () => {
      await failSignIns(100, spread);

      await change().expect(204);
    });

    it("counts nothing when the current password could not be checked", async () => {
      const busy = new AppException(ErrorCode.RATE_LIMITED, { retryAfterSeconds: 5 });
      for (let index = 0; index < 10; index += 1) {
        hasher.verify.mockRejectedValueOnce(busy);
        await change().expect(429);
      }

      await failChanges(5);
    });
  });
});
