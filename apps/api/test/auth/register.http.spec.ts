import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type INestApplication, VersioningType } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { Test } from "@nestjs/testing";
import * as argon2 from "argon2";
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
import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { ImageProcessService } from "../../src/image-process/image-process.service";
import { MailService } from "../../src/mail/mail.service";
import { PluginsService } from "../../src/plugins/plugins.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { MemoryRateLimitStore } from "../../src/rate-limit/memory-rate-limit.store";
import { RATE_LIMIT_STORE } from "../../src/rate-limit/rate-limit.constants";
import { SystemAdminSeed } from "../../src/seed/system-admin.seed";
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
const ADMIN = { userId: "admin", email: "admin@example.com", role: "ADMIN", sessionId: "s1" };
const DAY_MS = 86_400_000;
const PASSWORD = "password-123";

interface UserRow {
  id: string;
  email: string;
  passwordHash: string;
  name: string | null;
  role: "USER" | "ADMIN" | "BOT";
}

interface TokenRow {
  token: string;
  createdAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

describe("registration HTTP", () => {
  let app: INestApplication;
  let users: UserRow[] = [];
  let tokens: TokenRow[] = [];

  const userRecord = (data: Partial<UserRow>) => ({
    id: `user-${users.length + 1}`,
    name: null,
    role: "USER" as const,
    emailVerified: false,
    passwordChangedAt: new Date(),
    avatarUpdatedAt: null,
    availability: "AVAILABLE" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  });
  const user = {
    count: jest.fn(async () => users.length),
    findUnique: jest.fn(async ({ where }: { where: { email: string } }) =>
      users.find((row) => row.email === where.email),
    ),
    create: jest.fn(async ({ data }: { data: UserRow }) => {
      const row = userRecord(data) as UserRow;
      users.push(row);
      return row;
    }),
  };
  const joinToken = {
    findUnique: jest.fn(async ({ where }: { where: { token: string } }) =>
      tokens.find((row) => row.token === where.token),
    ),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const membership = { create: jest.fn() };
  const notification = { create: jest.fn() };
  const prisma = {
    systemSetting: { findMany: async () => [], upsert: async () => ({}) },
    user,
    joinToken,
    membership,
    notification,
  };
  const emailCodes = { issue: jest.fn() };
  const sessions = {
    authenticate: jest.fn(),
    create: jest.fn(),
    absoluteMaxAgeMs: () => DAY_MS,
  };
  const config = {
    isProduction: false,
    deriveKey: mockDeriveKey(SECRET),
    corsOrigins: [],
    adminEmail: "owner@gmail.com",
    adminPassword: PASSWORD,
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, SystemSettingsController],
      providers: [
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AppConfigService, useValue: config },
        { provide: SessionService, useValue: sessions },
        { provide: PrismaService, useValue: prisma },
        { provide: ImageProcessService, useValue: {} },
        { provide: STORAGE_SERVICE, useValue: {} },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
        { provide: MailService, useValue: {} },
        { provide: EmailCodeService, useValue: emailCodes },
        { provide: SYSTEM_CORE_VERSION, useValue: "1.2.3" },
        SettingsCipher,
        SystemSettingsService,
        AuthService,
        PasswordHasher,
        AuthThrottle,
        { provide: RATE_LIMIT_STORE, useValue: new MemoryRateLimitStore() },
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

  beforeEach(async () => {
    users = [];
    tokens = [];
    await access({
      registration: "open",
      allowedEmailDomains: null,
      maxJoinLinkDuration: "unlimited",
    });
    await requireVerification(false);
    await raiseRegistrationLimit();
    jest.clearAllMocks();
    sessions.authenticate.mockResolvedValue(null);
    sessions.create.mockResolvedValue({ rawToken: "raw-session" });
  });

  function send(method: "post" | "patch", path: string, body: object) {
    const csrf = createCsrfToken(deriveSecretKey(SECRET, "csrf"));
    return request(app.getHttpServer() as never)
      [method](`/api/v1${path}`)
      .set("Cookie", `sid=raw; csrf=${csrf}`)
      .set("X-CSRF-Token", csrf)
      .send(body);
  }

  async function access(patch: Record<string, unknown>): Promise<void> {
    sessions.authenticate.mockResolvedValue(ADMIN);
    await send("patch", "/system/settings/access", patch).expect(200);
    sessions.authenticate.mockResolvedValue(null);
  }

  // One app serves every test here, so their registrations add up in the same counter.
  async function raiseRegistrationLimit(): Promise<void> {
    sessions.authenticate.mockResolvedValue(ADMIN);
    await send("patch", "/system/settings/security", { maxRegistrationsPerIp: 1000 }).expect(200);
    sessions.authenticate.mockResolvedValue(null);
  }

  async function requireVerification(required: boolean): Promise<void> {
    sessions.authenticate.mockResolvedValue(ADMIN);
    if (required) {
      await send("patch", "/system/settings/mail", { enabled: true, host: "smtp.test" }).expect(
        200,
      );
      await send("patch", "/system/settings/security", { emailVerificationRequired: true }).expect(
        200,
      );
    } else {
      await send("patch", "/system/settings/security", { emailVerificationRequired: false }).expect(
        200,
      );
      await send("patch", "/system/settings/mail", { enabled: false }).expect(200);
    }
    sessions.authenticate.mockResolvedValue(null);
  }

  function register(email: string, joinToken?: string) {
    return send("post", "/auth/register", { email, password: PASSWORD, joinToken });
  }

  function seedToken(token: string, overrides: Partial<TokenRow> = {}): string {
    tokens.push({ token, createdAt: new Date(), expiresAt: null, revokedAt: null, ...overrides });
    return token;
  }

  function existing(email: string): void {
    users.push(userRecord({ email, passwordHash: "hash" }) as UserRow);
  }

  async function expectRejected(
    attempt: ReturnType<typeof register>,
    status: number,
    code: string,
  ): Promise<void> {
    const res = await attempt.expect(status);
    expect(res.body).toMatchObject({ code });
    expect(user.create).not.toHaveBeenCalled();
    expect(sessions.create).not.toHaveBeenCalled();
    expect(res.headers["set-cookie"]).toBeUndefined();
  }

  it("is open by default", async () => {
    await register("ali@gmail.com").expect(201);

    expect(user.create).toHaveBeenCalledTimes(1);
    expect(sessions.create).toHaveBeenCalledTimes(1);
  });

  it("rejects everyone when closed, even with an active token", async () => {
    await access({ registration: "closed" });

    await expectRejected(register("ali@gmail.com"), 403, "REGISTRATION_CLOSED");
    await expectRejected(register("ali@gmail.com", seedToken("t")), 403, "REGISTRATION_CLOSED");
    expect(joinToken.findUnique).not.toHaveBeenCalled();
  });

  it("requires a token in invitation mode", async () => {
    await access({ registration: "invitation" });

    await expectRejected(register("ali@gmail.com"), 403, "REGISTRATION_INVITE_REQUIRED");
  });

  it("rejects unknown, revoked, expired and limit-expired invitations", async () => {
    await access({ registration: "invitation", maxJoinLinkDuration: "7d" });
    const revoked = seedToken("revoked", { revokedAt: new Date() });
    const expired = seedToken("expired", { expiresAt: new Date(Date.now() - DAY_MS) });
    const capped = seedToken("capped", { createdAt: new Date(Date.now() - 10 * DAY_MS) });

    await expectRejected(register("ali@gmail.com", "missing"), 404, "JOIN_TOKEN_NOT_FOUND");
    for (const token of [revoked, expired, capped]) {
      await expectRejected(register("ali@gmail.com", token), 409, "JOIN_TOKEN_INACTIVE");
    }
  });

  it("registers through an active invitation without using it up or joining", async () => {
    await access({ registration: "invitation" });
    const token = seedToken("invite");
    const before = structuredClone(tokens);

    await register("ali@gmail.com", token).expect(201);
    await register("ayse@gmail.com", token).expect(201);

    expect(tokens).toStrictEqual(before);
    expect(joinToken.update).not.toHaveBeenCalled();
    expect(joinToken.delete).not.toHaveBeenCalled();
    expect(membership.create).not.toHaveBeenCalled();
    expect(notification.create).not.toHaveBeenCalled();
  });

  it("ignores a stale token while open", async () => {
    const expired = seedToken("expired", { expiresAt: new Date(Date.now() - DAY_MS) });

    await register("ali@gmail.com", expired).expect(201);

    expect(joinToken.findUnique).not.toHaveBeenCalled();
  });

  it("matches the whole email domain, ignoring case", async () => {
    await access({ allowedEmailDomains: ["acme.com"] });

    await expectRejected(register("ali@gmail.com"), 422, "EMAIL_DOMAIN_NOT_ALLOWED");
    await expectRejected(register("ali@mail.acme.com"), 422, "EMAIL_DOMAIN_NOT_ALLOWED");
    await expectRejected(register("ali@notacme.com"), 422, "EMAIL_DOMAIN_NOT_ALLOWED");
    await register("Ali@ACME.com").expect(201);
  });

  it("applies the domain list to invitations", async () => {
    await access({ registration: "invitation", allowedEmailDomains: ["acme.com"] });
    const token = seedToken("invite");

    await expectRejected(register("ali@gmail.com", token), 422, "EMAIL_DOMAIN_NOT_ALLOWED");
    await register("ali@acme.com", token).expect(201);
  });

  it("reports an email in use only after every access rule passes", async () => {
    existing("ali@gmail.com");
    await expectRejected(register("ali@gmail.com"), 409, "AUTH_EMAIL_IN_USE");
    user.findUnique.mockClear();

    await access({ allowedEmailDomains: ["acme.com"] });
    await expectRejected(register("ali@gmail.com"), 422, "EMAIL_DOMAIN_NOT_ALLOWED");
    await access({ registration: "invitation" });
    await expectRejected(register("ali@gmail.com"), 403, "REGISTRATION_INVITE_REQUIRED");
    await access({ registration: "closed" });
    await expectRejected(register("ali@gmail.com"), 403, "REGISTRATION_CLOSED");

    expect(user.findUnique).not.toHaveBeenCalled();
  });

  describe("email verification", () => {
    const createdWith = () =>
      (user.create.mock.calls[0] as unknown as [{ data: UserRow & { emailVerified: boolean } }])[0]
        .data;

    it("creates a verified user and sends nothing while verification is not required", async () => {
      const res = await register("ali@gmail.com").expect(201);

      expect(createdWith().emailVerified).toBe(true);
      expect(emailCodes.issue).not.toHaveBeenCalled();
      expect(res.body.user).toMatchObject({ emailVerified: true, emailVerificationPending: false });
    });

    it("creates a pending user, issues a session and sends a code when required", async () => {
      await requireVerification(true);

      const res = await register("ali@gmail.com").expect(201);

      expect(createdWith().emailVerified).toBe(false);
      expect(sessions.create).toHaveBeenCalledTimes(1);
      expect(emailCodes.issue).toHaveBeenCalledWith("user-1", "EMAIL_VERIFICATION");
      expect(res.body.user).toMatchObject({ emailVerified: false, emailVerificationPending: true });
    });

    it("creates a verified user when the setting is on but mail is off", async () => {
      await requireVerification(true);
      sessions.authenticate.mockResolvedValue(ADMIN);
      await send("patch", "/system/settings/mail", { enabled: false }).expect(200);
      sessions.authenticate.mockResolvedValue(null);

      await register("ali@gmail.com").expect(201);

      expect(createdWith().emailVerified).toBe(true);
      expect(emailCodes.issue).not.toHaveBeenCalled();
    });

    it("still registers the user when the code email fails", async () => {
      await requireVerification(true);
      emailCodes.issue.mockRejectedValueOnce(new Error("smtp down"));

      const res = await register("ali@gmail.com").expect(201);

      expect(res.body.user).toMatchObject({ emailVerificationPending: true });
      expect(sessions.create).toHaveBeenCalledTimes(1);
    });

    it("sends nothing to a visitor rejected by the domain check", async () => {
      await requireVerification(true);
      await access({ allowedEmailDomains: ["acme.com"] });

      await expectRejected(register("ali@gmail.com"), 422, "EMAIL_DOMAIN_NOT_ALLOWED");

      expect(emailCodes.issue).not.toHaveBeenCalled();
    });
  });

  it("applies a change to the next request", async () => {
    await register("ali@gmail.com").expect(201);
    await access({ registration: "closed" });
    jest.clearAllMocks();
    sessions.authenticate.mockResolvedValue(null);

    await expectRejected(register("ayse@gmail.com"), 403, "REGISTRATION_CLOSED");
  });

  describe("accounts outside registration", () => {
    beforeEach(async () => {
      await access({ registration: "closed", allowedEmailDomains: ["acme.com"] });
    });

    it("still signs in an existing user from an unlisted domain", async () => {
      users.push(
        userRecord({
          email: "ali@gmail.com",
          passwordHash: await argon2.hash(PASSWORD),
        }) as UserRow,
      );

      await send("post", "/auth/login", { email: "ali@gmail.com", password: PASSWORD }).expect(200);

      expect(sessions.create).toHaveBeenCalledTimes(1);
    });

    it("still creates a plugin persona", async () => {
      const pluginsDir = await mkdtemp(join(tmpdir(), "register-persona-"));
      const manifest = {
        id: "hello",
        version: "0.0.1",
        engines: { core: "^0.1.0", sdk: "^0.1.0" },
        persona: { name: "Hello" },
      };
      const plugin = { pluginId: "hello", root: "/plugins/hello", manifest };
      const tx = { user, pluginInstall: { update: jest.fn() } };
      const plugins = new PluginsService(
        {
          ...tx,
          pluginInstall: {
            ...tx.pluginInstall,
            upsert: async () => ({ pluginId: "hello", enabled: true, personaUserId: null }),
          },
          $transaction: async (run: (client: typeof tx) => Promise<unknown>) => run(tx),
        } as never,
        {
          discover: async () => [plugin],
          launch: async (_plugin: unknown, options: { beforeStart: () => Promise<boolean> }) =>
            options.beforeStart(),
        } as never,
        {} as never,
        { configure: jest.fn() } as never,
        {} as never,
        { configure: jest.fn() } as never,
        {} as never,
        { configure: jest.fn() } as never,
        {} as never,
        { configure: jest.fn() } as never,
        { pluginsDir } as never,
        {} as never,
        {} as never,
        { core: "0.1.0", sdk: "0.1.0" },
        new PasswordHasher(),
      );

      try {
        await plugins.onModuleInit();
      } finally {
        await rm(pluginsDir, { recursive: true, force: true });
      }

      expect(users).toMatchObject([{ email: "hello@bot.example.com", role: "BOT" }]);
    });

    it("still creates the bootstrap admin", async () => {
      await new SystemAdminSeed(app.get(PrismaService), app.get(AppConfigService)).run();

      expect(users).toMatchObject([{ email: "owner@gmail.com", role: "ADMIN" }]);
    });
  });
});
