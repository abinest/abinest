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
import { mockDeriveKey } from "../config/mock-derive-key";
import { testThrottle } from "../rate-limit/test-throttle";
import { fakeAccessSettings } from "../system-settings/access-settings.fake";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

describeDb("password reset against PostgreSQL", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const OLD_PASSWORD = "old-password-1";
  const NEW_PASSWORD = "new-password-9";

  let prisma: PrismaService;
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

  beforeAll(async () => {
    prisma = new PrismaService({ databaseUrl } as AppConfigService);
    await prisma.$connect();
    sendTemplate = jest.fn();
    const settings = fakeAccessSettings(
      {},
      { passwordHistoryCount: 5, passwordExpiryDays: 30, passwordMinLength: 8 },
      { enabled: true },
    );
    const sessions = new SessionService(prisma, settings);
    const emailCodes = new EmailCodeService(
      prisma,
      { deriveKey: mockDeriveKey("integration-secret") } as AppConfigService,
      { enabled: true, sendTemplate } as never,
    );
    auth = new AuthService(
      prisma,
      sessions,
      {} as never,
      {} as never,
      settings,
      emailCodes,
      new PasswordHasher(),
      testThrottle(),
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
});
