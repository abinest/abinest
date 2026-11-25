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

function createConfigMock() {
  return {
    sessionTtlDays: 7,
    sessionIdleHours: 12,
  };
}

describe("SessionService", () => {
  const prisma = createPrismaMock();
  const config = createConfigMock();
  const service = new SessionService(prisma as never, config as never);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a session with hashed token and both TTLs", async () => {
    prisma.session.create.mockResolvedValue({ id: "sess-1" });

    const result = await service.create("user-1", { userAgent: "ua", ip: "1.2.3.4" });

    expect(result.sessionId).toBe("sess-1");
    expect(result.rawToken.length).toBeGreaterThan(20);
    const data = prisma.session.create.mock.calls[0][0].data as {
      tokenHash: string;
      userId: string;
      expiresAt: Date;
      idleExpiresAt: Date;
      userAgent: string;
      ip: string;
    };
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
      user: { id: "user-1", email: "a@b.com", role: "USER" },
    });
    prisma.session.update.mockResolvedValue({});

    const auth = await service.authenticate("raw-token");

    expect(auth).toEqual({
      sessionId: "sess-1",
      userId: "user-1",
      email: "a@b.com",
      role: "USER",
    });
    const update = prisma.session.update.mock.calls[0][0].data as { idleExpiresAt: Date };
    expect(update.idleExpiresAt.getTime()).toBeLessThanOrEqual(expiresAt.getTime());
  });

  it("re-checks a valid session without sliding idle when slideIdle is false", async () => {
    prisma.session.findUnique.mockResolvedValue({
      id: "sess-1",
      revokedAt: null,
      expiresAt: new Date(Date.now() + DAY_IN_MS),
      idleExpiresAt: new Date(Date.now() + HOUR_IN_MS),
      user: { id: "user-1", email: "a@b.com", role: "USER" },
    });

    const auth = await service.authenticate("raw-token", { slideIdle: false });

    expect(auth.sessionId).toBe("sess-1");
    expect(prisma.session.update).not.toHaveBeenCalled();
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
      user: { id: "user-1", email: "a@b.com", role: "USER" },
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
      user: { id: "user-1", email: "a@b.com", role: "USER" },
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
      user: { id: "user-1", email: "a@b.com", role: "USER" },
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
        data: { revokedAt: expect.any(Date) },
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
      data: { revokedAt: expect.any(Date) },
    });
    expect(hook).toHaveBeenCalledWith(["sess-a", "sess-b"]);
  });
});
