import { resolve } from "node:path";

import { ErrorCode } from "@abinest/contracts";
import * as argon2 from "argon2";
import { config as loadEnv } from "dotenv";

import { AuthService } from "../../src/auth/auth.service";
import { EmailCodeService } from "../../src/auth/email-code.service";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { SessionService } from "../../src/auth/session.service";
import { type AppConfigService } from "../../src/config/app-config.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { type AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { mockDeriveKey } from "../config/mock-derive-key";
import { testThrottle } from "../rate-limit/test-throttle";
import { fakeAccessSettings } from "../system-settings/access-settings.fake";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;
const SECURITY = { passwordHistoryCount: 5, passwordExpiryDays: 30, passwordMinLength: 8 };

describeDb("password reset against PostgreSQL", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const OLD_PASSWORD = "old-password-1";
  const NEW_PASSWORD = "new-password-9";

  let prisma: PrismaService;
  let sessions: SessionService;
  let emailCodes: EmailCodeService;
  let auth: AuthService;
  let sendTemplate: jest.Mock;
  let userId: string;
  const email = `reset-it-${suffix}@example.test`;
  const botEmail = `reset-it-bot-${suffix}@example.test`;
  let botId: string;

  const lastCode = (): string => {
    const calls = sendTemplate.mock.calls as [{ vars: { code: string } }][];
    return calls[calls.length - 1][0].vars.code;
  };
  const issuedCodes = () => sendTemplate.mock.calls.length;
  const settle = () => new Promise((done) => setTimeout(done, 200));
  const requestCode = async (address = email) => {
    await prisma.emailCode.deleteMany({ where: { userId } });
    await auth.requestPasswordReset(address);
    await settle();
  };
  const requestNewCode = async () => {
    await prisma.emailCode.updateMany({
      where: { userId },
      data: { issuedAt: new Date(Date.now() - 61_000) },
    });
    await auth.requestPasswordReset(email);
    await settle();
  };
  const buildAuth = (
    throttle: AuthThrottle = testThrottle(),
    settings: SystemSettingsService = fakeAccessSettings({}, SECURITY, { enabled: true }),
  ) =>
    new AuthService(
      prisma,
      sessions,
      {} as never,
      {} as never,
      settings,
      emailCodes,
      new PasswordHasher(),
      throttle,
    );

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();
    sendTemplate = jest.fn();
    sessions = new SessionService(prisma, fakeAccessSettings({}, SECURITY));
    emailCodes = new EmailCodeService(
      prisma,
      { deriveKey: mockDeriveKey("integration-secret") } as AppConfigService,
      { enabled: true, sendTemplate } as never,
    );

    const passwordHash = await argon2.hash(OLD_PASSWORD);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        emailVerified: false,
        passwordChangedAt: new Date(Date.now() - 90 * 86_400_000),
        passwordHistories: { create: { passwordHash } },
      },
      select: { id: true },
    });
    userId = user.id;
    const bot = await prisma.user.create({
      data: { email: botEmail, passwordHash: "x", role: "BOT" },
      select: { id: true },
    });
    botId = bot.id;
  });

  beforeEach(async () => {
    auth = buildAuth();
    sendTemplate.mockClear();
    await prisma.session.deleteMany({ where: { userId } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [userId, botId] } } });
    await prisma.$disconnect();
  });

  const userRow = () => prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const confirm = (code: string, newPassword = NEW_PASSWORD, address = email) =>
    auth.confirmPasswordReset({ email: address, code, newPassword });
  const wrong = (code: string) => `${(Number(code[0]) + 1) % 10}${code.slice(1)}`;
  const outcome = (attempt: Promise<unknown>) =>
    attempt.then(
      () => "ok",
      (error: { code?: string }) => error.code,
    );
  const guess = async (count: number) => {
    for (let index = 0; index < count; index += 1) {
      await expect(confirm(wrong(lastCode()))).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
    }
  };
  const resetAttempts = () =>
    prisma.emailCode.findUniqueOrThrow({
      where: { userId_purpose: { userId, purpose: "PASSWORD_RESET" } },
      select: { attempts: true },
    });

  it("sets the password, records history, verifies the email and ends an expired password", async () => {
    await requestCode("Reset-IT-" + suffix.toUpperCase() + "@Example.Test");
    expect(issuedCodes()).toBe(1);

    await confirm(lastCode());

    const row = await userRow();
    expect(await argon2.verify(row.passwordHash, NEW_PASSWORD)).toBe(true);
    expect(row.emailVerified).toBe(true);
    expect(Date.now() - row.passwordChangedAt.getTime()).toBeLessThan(60_000);
    const history = await prisma.passwordHistory.findMany({ where: { userId } });
    expect(history).toHaveLength(2);
    expect(
      await Promise.all(history.map((h) => argon2.verify(h.passwordHash, NEW_PASSWORD))),
    ).toContain(true);
  });

  it("uses the code up", async () => {
    await requestCode();
    const code = lastCode();
    await confirm(code, "another-pass-5");

    await expect(confirm(code, "third-password-6")).rejects.toMatchObject({
      code: ErrorCode.EMAIL_CODE_INVALID,
    });
  });

  it("revokes every session of the user and creates none", async () => {
    await prisma.session.createMany({
      data: ["a", "b"].map((name) => ({
        tokenHash: `reset-it-${suffix}-${name}`,
        userId,
        expiresAt: new Date(Date.now() + 86_400_000),
        idleExpiresAt: new Date(Date.now() + 3_600_000),
      })),
    });
    await requestCode();

    await confirm(lastCode(), "fresh-password-7");

    const sessions = await prisma.session.findMany({ where: { userId } });
    expect(sessions).toHaveLength(2);
    expect(sessions.every((session) => session.revokedAt !== null)).toBe(true);
  });

  it("keeps the code usable after a weak password and counts the attempt", async () => {
    await requestCode();
    const code = lastCode();

    await expect(confirm(code, "short")).rejects.toMatchObject({
      code: ErrorCode.PASSWORD_POLICY_VIOLATION,
    });

    const stored = await prisma.emailCode.findUniqueOrThrow({
      where: { userId_purpose: { userId, purpose: "PASSWORD_RESET" } },
    });
    expect(stored.attempts).toBe(1);
    expect(stored.usedAt).toBeNull();
    await expect(confirm(code, "strong-password-3")).resolves.toBeUndefined();
  });

  it("rejects a password from the history and changes nothing", async () => {
    await requestCode();
    await confirm(lastCode(), "history-password-4");
    await prisma.emailCode.deleteMany({ where: { userId } });
    await requestCode();
    const before = await userRow();

    await expect(confirm(lastCode(), "history-password-4")).rejects.toMatchObject({
      code: ErrorCode.PASSWORD_POLICY_VIOLATION,
      fieldErrors: [{ path: "newPassword", message: "history" }],
    });

    expect((await userRow()).passwordHash).toBe(before.passwordHash);
  });

  it("does not accept a verification code as a reset code", async () => {
    await prisma.emailCode.deleteMany({ where: { userId } });
    const emailCodes = new EmailCodeService(
      prisma,
      { deriveKey: mockDeriveKey("integration-secret") } as AppConfigService,
      { enabled: true, sendTemplate } as never,
    );
    await emailCodes.issue(userId, "EMAIL_VERIFICATION");

    await expect(confirm(lastCode(), "yet-another-pw-8")).rejects.toMatchObject({
      code: ErrorCode.EMAIL_CODE_INVALID,
    });
  });

  it("answers an unknown address like a wrong code and sends nothing", async () => {
    sendTemplate.mockClear();
    await auth.requestPasswordReset(`nobody-${suffix}@example.test`);
    await settle();
    expect(issuedCodes()).toBe(0);

    await expect(
      confirm("123456", NEW_PASSWORD, `nobody-${suffix}@example.test`),
    ).rejects.toMatchObject({
      code: ErrorCode.EMAIL_CODE_INVALID,
    });
  });

  it("issues nothing for a BOT", async () => {
    await auth.requestPasswordReset(botEmail);
    await settle();

    expect(issuedCodes()).toBe(0);
    expect(await prisma.emailCode.count({ where: { userId: botId } })).toBe(0);
  });

  it("sends one email for two requests within a minute and answers both the same way", async () => {
    await prisma.emailCode.deleteMany({ where: { userId } });

    await expect(auth.requestPasswordReset(email)).resolves.toBeUndefined();
    await expect(auth.requestPasswordReset(email)).resolves.toBeUndefined();
    await settle();

    expect(issuedCodes()).toBe(1);
  });

  it("does not give attempts back for a new code and then refuses the correct one", async () => {
    await requestCode();
    await guess(5);
    await requestNewCode();
    await guess(5);
    await requestNewCode();
    const before = await userRow();

    const error: unknown = await confirm(lastCode()).catch((caught: unknown) => caught);

    expect(error).toMatchObject({ code: ErrorCode.RATE_LIMITED });
    expect((error as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(86_000);
    expect((await userRow()).passwordHash).toBe(before.passwordHash);
    expect((await resetAttempts()).attempts).toBe(0);
  });

  it("answers an unknown address with the same sequence as a registered one", async () => {
    const unknown = `nobody-cap-${suffix}@example.test`;
    await requestCode();
    const code = lastCode();
    const registered: unknown[] = [];
    const unregistered: unknown[] = [];
    for (let index = 0; index < 11; index += 1) {
      registered.push(await outcome(confirm(wrong(code))));
      unregistered.push(await outcome(confirm(wrong(code), NEW_PASSWORD, unknown)));
    }

    expect(registered).toEqual([
      ...Array<string>(10).fill(ErrorCode.EMAIL_CODE_INVALID),
      ErrorCode.RATE_LIMITED,
    ]);
    expect(unregistered).toEqual(registered);
  });

  it("compares at most the attempts left when guesses arrive at once", async () => {
    await requestCode();
    await guess(5);
    await requestNewCode();
    await guess(3);

    const results = await Promise.all(
      Array.from({ length: 20 }, () => outcome(confirm(wrong(lastCode())))),
    );

    expect(results.filter((code) => code === ErrorCode.EMAIL_CODE_INVALID)).toHaveLength(2);
    expect(results.filter((code) => code === ErrorCode.RATE_LIMITED)).toHaveLength(18);
    expect((await resetAttempts()).attempts).toBe(5);
  });

  it("gives back only the attempt of a successful reset", async () => {
    await requestCode();
    await guess(5);
    await requestNewCode();
    await guess(4);

    await confirm(lastCode(), "counted-password-1");

    await expect(confirm(wrong(lastCode()))).rejects.toMatchObject({
      code: ErrorCode.EMAIL_CODE_INVALID,
    });
    await expect(confirm(wrong(lastCode()))).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMITED,
    });
  });

  it("keeps counting an attempt whose new password was rejected", async () => {
    await requestCode();
    await guess(5);
    await requestNewCode();
    await guess(4);
    await expect(confirm(lastCode(), "short")).rejects.toMatchObject({
      code: ErrorCode.PASSWORD_POLICY_VIOLATION,
    });
    await requestNewCode();

    await expect(confirm(lastCode(), "policy-password-2")).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMITED,
    });
  });

  it("counts nothing while mail is disabled", async () => {
    const throttle = testThrottle();
    const mailOff = buildAuth(throttle, fakeAccessSettings({}, SECURITY, { enabled: false }));
    for (let index = 0; index < 11; index += 1) {
      await expect(
        mailOff.confirmPasswordReset({ email, code: "123456", newPassword: NEW_PASSWORD }),
      ).rejects.toMatchObject({ code: ErrorCode.MAIL_DISABLED });
    }
    auth = buildAuth(throttle);
    await requestCode();

    await expect(confirm(lastCode(), "mail-off-password-3")).resolves.toBeUndefined();
  });
});
