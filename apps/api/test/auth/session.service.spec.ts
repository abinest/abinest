import { ErrorCode } from "@abinest/contracts";

import { SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const HOUR_IN_MS = 60 * 60 * 1000;

function createPrismaMock() {
  return {
    session: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
}

/** First Prisma call's `data`; the service always passes a single `{ data }` argument. */
function firstCallData<T>(mock: jest.Mock): T {
  const calls = mock.mock.calls as [{ data: T }][];
  return calls[0][0].data;
}

function createSettingsMock() {
  const security: {
    sessionTtlDays: number;
    sessionIdleHours: number;
    emailVerificationRequired: boolean;
    passwordExpiryDays: number | null;
  } = {
    sessionTtlDays: 7,
    sessionIdleHours: 12,
    emailVerificationRequired: false,
    passwordExpiryDays: 90,
  };
  const mail = { enabled: false };
  const groups: Record<string, unknown> = { security, mail };
  return {
    security,
    mail,
    get: jest.fn((group: string) => groups[group]),
  };
}

describe("SessionService", () => {
  const prisma = createPrismaMock();
  const settings = createSettingsMock();
  const service = new SessionService(prisma as never, settings as never);

  beforeEach(() => {
    jest.clearAllMocks();
    settings.security.sessionTtlDays = 7;
    settings.security.sessionIdleHours = 12;
    settings.security.passwordExpiryDays = 90;
    settings.security.emailVerificationRequired = false;
    settings.mail.enabled = false;
  });

  it("applies a changed TTL to the next session without a restart", async () => {
    prisma.session.create.mockResolvedValue({ id: "sess-2" });
    settings.security.sessionTtlDays = 30;
    settings.security.sessionIdleHours = 2;
    const before = Date.now();

    await service.create("user-1", {});

    const data = firstCallData<{ expiresAt: Date; idleExpiresAt: Date }>(prisma.session.create);
    expect(data.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30 * DAY_IN_MS);
    expect(data.idleExpiresAt.getTime()).toBeLessThan(before + 3 * HOUR_IN_MS);
    expect(service.absoluteMaxAgeMs()).toBe(30 * DAY_IN_MS);
  });

  it("creates a session with hashed token and both TTLs", async () => {
    prisma.session.create.mockResolvedValue({ id: "sess-1" });

    const result = await service.create("user-1", { userAgent: "ua", ip: "1.2.3.4" });

    expect(result.sessionId).toBe("sess-1");
    expect(result.rawToken.length).toBeGreaterThan(20);
    const data = firstCallData<{
      tokenHash: string;
      userId: string;
      expiresAt: Date;
      idleExpiresAt: Date;
      userAgent: string;
      ip: string;
    }>(prisma.session.create);
    expect(data.userId).toBe("user-1");
    expect(data.tokenHash).toHaveLength(64);
    expect(data.tokenHash).not.toBe(result.rawToken);
    expect(data.userAgent).toBe("ua");
    expect(data.ip).toBe("1.2.3.4");
    expect(data.expiresAt.getTime() - Date.now()).toBeGreaterThan(6 * DAY_IN_MS);
    expect(data.idleExpiresAt.getTime() - Date.now()).toBeLessThan(13 * HOUR_IN_MS);
  });

  it("authenticates a valid session and slides idle without past expiresAt", async () => {
    const expiresAt = new Date(Date.now() + DAY_IN_MS);
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt,
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: {
        id: "user-1",
        email: "a@b.com",
        role: "USER",
        passwordChangedAt: new Date(),
        emailVerified: false,
      },
    });
    prisma.session.update.mockResolvedValue({});

    const auth = await service.authenticate("raw-token");

    expect(auth).toEqual({
      sessionId: "sess-1",
      userId: "user-1",
      email: "a@b.com",
      role: "USER",
      passwordExpired: false,
      emailVerificationPending: false,
    });
    const update = firstCallData<{ idleExpiresAt: Date }>(prisma.session.update);
    expect(update.idleExpiresAt.getTime()).toBeLessThanOrEqual(expiresAt.getTime());
  });

  it("keeps an existing session's expiresAt after the TTL setting is lowered", async () => {
    const expiresAt = new Date(Date.now() + 10 * DAY_IN_MS);
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt,
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt: new Date() },
    });
    prisma.session.update.mockResolvedValue({});
    settings.security.sessionTtlDays = 1;
    settings.security.sessionIdleHours = 4;

    await service.authenticate("raw-token");

    const update = firstCallData<Record<string, unknown>>(prisma.session.update);
    expect(Object.keys(update)).toEqual(["idleExpiresAt"]);
    expect((update.idleExpiresAt as Date).getTime()).toBeLessThanOrEqual(
      Date.now() + 4 * HOUR_IN_MS,
    );
  });

  it("re-checks a valid session without sliding idle when slideIdle is false", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + DAY_IN_MS),
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt: new Date() },
    });

    const auth = await service.authenticate("raw-token", { slideIdle: false });

    expect(auth.sessionId).toBe("sess-1");
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  describe("password expiry", () => {
    const DAY = DAY_IN_MS;

    function sessionOf(passwordChangedAt: Date) {
      return {
        id: "sess-1",
        revokedAt: null,
        expiresAt: new Date(Date.now() + DAY),
        idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
        user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt },
      };
    }

    it("reports a password older than passwordExpiryDays as expired and keeps the session valid", async () => {
      prisma.session.findUnique.mockResolvedValue(sessionOf(new Date(Date.now() - 91 * DAY)));
      prisma.session.update.mockResolvedValue({});

      const auth = await service.authenticate("raw");

      expect(auth.passwordExpired).toBe(true);
      expect(prisma.session.update).toHaveBeenCalledTimes(1);
    });

    it("reports a recent password as not expired", async () => {
      prisma.session.findUnique.mockResolvedValue(sessionOf(new Date(Date.now() - 10 * DAY)));
      prisma.session.update.mockResolvedValue({});

      expect((await service.authenticate("raw")).passwordExpired).toBe(false);
    });

    it("never expires when passwordExpiryDays is null", async () => {
      settings.security.passwordExpiryDays = null;
      prisma.session.findUnique.mockResolvedValue(sessionOf(new Date(Date.now() - 4000 * DAY)));
      prisma.session.update.mockResolvedValue({});

      expect((await service.authenticate("raw")).passwordExpired).toBe(false);
    });

    it("applies a shortened limit on the next check", async () => {
      prisma.session.findUnique.mockResolvedValue(sessionOf(new Date(Date.now() - 40 * DAY)));
      prisma.session.update.mockResolvedValue({});
      expect((await service.authenticate("raw")).passwordExpired).toBe(false);

      settings.security.passwordExpiryDays = 30;

      expect((await service.authenticate("raw")).passwordExpired).toBe(true);
    });

    it("reports expiry on a re-check that does not slide idle", async () => {
      prisma.session.findUnique.mockResolvedValue(sessionOf(new Date(Date.now() - 91 * DAY)));

      const auth = await service.authenticate("raw", { slideIdle: false });

      expect(auth.passwordExpired).toBe(true);
      expect(prisma.session.update).not.toHaveBeenCalled();
    });
  });

  describe("email verification", () => {
    function sessionOf(emailVerified: boolean) {
      return {
        id: "sess-1",
        revokedAt: null,
        expiresAt: new Date(Date.now() + DAY_IN_MS),
        idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
        user: {
          id: "user-1",
          email: "a@b.com",
          role: "USER",
          passwordChangedAt: new Date(),
          emailVerified,
        },
      };
    }

    beforeEach(() => {
      prisma.session.update.mockResolvedValue({});
    });

    it("is pending for an unverified user while the setting and mail are on", async () => {
      settings.security.emailVerificationRequired = true;
      settings.mail.enabled = true;
      prisma.session.findUnique.mockResolvedValue(sessionOf(false));

      const auth = await service.authenticate("raw");

      expect(auth.emailVerificationPending).toBe(true);
      expect(prisma.session.update).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["the setting is off", false, true, false],
      ["mail is off", true, false, false],
      ["the user is verified", true, true, true],
    ])("is not pending when %s", async (_name, required, mailOn, verified) => {
      settings.security.emailVerificationRequired = required;
      settings.mail.enabled = mailOn;
      prisma.session.findUnique.mockResolvedValue(sessionOf(verified));

      expect((await service.authenticate("raw")).emailVerificationPending).toBe(false);
    });

    it("follows a settings change on the next check", async () => {
      prisma.session.findUnique.mockResolvedValue(sessionOf(false));
      expect((await service.authenticate("raw")).emailVerificationPending).toBe(false);

      settings.security.emailVerificationRequired = true;
      settings.mail.enabled = true;

      expect((await service.authenticate("raw")).emailVerificationPending).toBe(true);
    });

    it("reports pending on a re-check that does not slide idle", async () => {
      settings.security.emailVerificationRequired = true;
      settings.mail.enabled = true;
      prisma.session.findUnique.mockResolvedValue(sessionOf(false));

      const auth = await service.authenticate("raw", { slideIdle: false });

      expect(auth.emailVerificationPending).toBe(true);
      expect(prisma.session.update).not.toHaveBeenCalled();
    });
  });

  it("rejects a BOT session without sliding idle", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-bot",
      revokedAt: null,
      expiresAt: new Date(Date.now() + DAY_IN_MS),
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "bot-1", email: "hello@bot.example.com", role: "BOT" },
    });

    await expect(service.authenticate("raw-token")).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it("rejects a missing raw token", async () => {
    await expect(service.authenticate(undefined)).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(prisma.session.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an unknown hash", async () => {
    prisma.session.findUnique.mockResolvedValue(null);
    await expect(service.authenticate("missing")).rejects.toBeInstanceOf(AppException);
  });

  it("rejects a revoked session without sliding", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + DAY_IN_MS),
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt: new Date() },
    });
    await expect(service.authenticate("raw")).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it("rejects an idle-expired session without sliding", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + DAY_IN_MS),
      idleExpiresAt: new Date(Date.now() - 1000),
      user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt: new Date() },
    });
    await expect(service.authenticate("raw")).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it("rejects an absolutely expired session without sliding", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1000),
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "user-1", email: "a@b.com", role: "USER", passwordChangedAt: new Date() },
    });
    await expect(service.authenticate("raw")).rejects.toMatchObject({
      code: ErrorCode.UNAUTHORIZED,
    });
    expect(prisma.session.update).not.toHaveBeenCalled();
  });

  it("revokes the presented raw token when present and notifies the disconnect hook", async () => {
    prisma.session.findUnique.mockResolvedValue({ id: "sess-1", revokedAt: null });
    prisma.session.updateMany.mockResolvedValue({ count: 1 });
    const hook = jest.fn();
    service.onSessionsRevoked(hook);

    await service.revoke("raw");

    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { revokedAt: expect.any(Date) as Date },
      }),
    );
    expect(hook).toHaveBeenCalledWith(["sess-1"]);
  });

  it("no-ops revoke when the cookie is missing", async () => {
    await service.revoke(undefined);
    expect(prisma.session.findUnique).not.toHaveBeenCalled();
    expect(prisma.session.updateMany).not.toHaveBeenCalled();
  });

  it("revokes every other active session for the user and notifies the disconnect hook", async () => {
    prisma.session.findMany.mockResolvedValue([{ id: "sess-a" }, { id: "sess-b" }]);
    prisma.session.updateMany.mockResolvedValue({ count: 2 });
    const hook = jest.fn();
    service.onSessionsRevoked(hook);

    await service.revokeOthers("user-1", "keep-me");

    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["sess-a", "sess-b"] }, revokedAt: null },
      data: { revokedAt: expect.any(Date) as Date },
    });
    expect(hook).toHaveBeenCalledWith(["sess-a", "sess-b"]);
  });

  it("revokes every active session, keeping none, and notifies the disconnect hook", async () => {
    prisma.session.findMany.mockResolvedValue([{ id: "sess-a" }, { id: "sess-b" }]);
    prisma.session.updateMany.mockResolvedValue({ count: 2 });
    const hook = jest.fn();
    service.onSessionsRevoked(hook);

    await service.revokeAll("user-1");

    expect(prisma.session.findMany).toHaveBeenCalledWith({
      where: { userId: "user-1", revokedAt: null },
      select: { id: true },
    });
    expect(prisma.session.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["sess-a", "sess-b"] }, revokedAt: null },
      data: { revokedAt: expect.any(Date) as Date },
    });
    expect(hook).toHaveBeenCalledWith(["sess-a", "sess-b"]);
  });

  it("does nothing when the user has no active session", async () => {
    prisma.session.findMany.mockResolvedValue([]);
    const hook = jest.fn();
    service.onSessionsRevoked(hook);

    await service.revokeAll("user-1");

    expect(prisma.session.updateMany).not.toHaveBeenCalled();
    expect(hook).not.toHaveBeenCalled();
  });
});
