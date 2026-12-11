import { Readable } from "node:stream";

import { defaultStatusForCode, ErrorCode, type ResolvedSystemSettings } from "@abinest/contracts";

import { AuthService, type UploadedAvatarPart } from "../../src/auth/auth.service";
import { PasswordHasher } from "../../src/auth/password-hasher.service";
import { type SessionService } from "../../src/auth/session.service";
import { AppException } from "../../src/common/errors/app.exception";
import { type ImageProcessService } from "../../src/image-process/image-process.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { type AuthThrottle } from "../../src/rate-limit/auth-throttle.service";
import { type StorageService } from "../../src/storage/storage.types";
import { testThrottle } from "../rate-limit/test-throttle";
import { fakeAccessSettings } from "../system-settings/access-settings.fake";

import type * as Argon2 from "argon2";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const userRow = {
  id: "user-1",
  email: "ada@example.com",
  passwordHash: "hash",
  passwordChangedAt: new Date("2026-01-01T00:00:00.000Z"),
  name: "Ada",
  role: "USER" as const,
  emailVerified: false,
  avatarUpdatedAt: null as Date | null,
  availability: "AVAILABLE" as const,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

function fakeEmailCodes(): never {
  return { issue: jest.fn(), check: jest.fn(), consume: jest.fn() } as never;
}

function pngPart(overrides: Partial<UploadedAvatarPart> = {}): UploadedAvatarPart {
  return {
    buffer: Buffer.from("png-bytes"),
    originalname: "avatar.png",
    mimetype: "image/png",
    size: 9,
    ...overrides,
  };
}

describe("defaultStatusForCode AVATAR_NOT_FOUND", () => {
  it("maps AVATAR_NOT_FOUND to 404", () => {
    expect(defaultStatusForCode(ErrorCode.AVATAR_NOT_FOUND)).toBe(404);
  });
});

describe("AuthService profile", () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
  };

  const sessions: jest.Mocked<Pick<SessionService, "create" | "revoke" | "revokeOthers">> = {
    create: jest.fn(),
    revoke: jest.fn(),
    revokeOthers: jest.fn(),
  };

  const imageProcess: jest.Mocked<Pick<ImageProcessService, "process">> = {
    process: jest.fn(),
  };

  const storage: jest.Mocked<Pick<StorageService, "putObject" | "getObject" | "deleteObject">> = {
    putObject: jest.fn(),
    getObject: jest.fn(),
    deleteObject: jest.fn(),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      fakeAccessSettings(),
      fakeEmailCodes(),
      new PasswordHasher(),
      testThrottle(),
    );
    storage.putObject.mockResolvedValue(undefined);
    storage.deleteObject.mockResolvedValue(undefined);
  });

  it("updates name and returns public user with avatarUpdatedAt", async () => {
    prisma.user.update.mockResolvedValue({ ...userRow, name: "Ada Lovelace" });

    const result = await service.updateProfile("user-1", { name: "Ada Lovelace" });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { name: "Ada Lovelace" },
    });
    expect(result.name).toBe("Ada Lovelace");
    expect(result).not.toHaveProperty("passwordHash");
    expect(result.avatarUpdatedAt).toBeNull();
    expect(result.availability).toBe("AVAILABLE");
    expect(result).not.toHaveProperty("preferences");
  });

  it("returns me without preferences", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow);

    const me = await service.me("user-1");

    expect(me.email).toBe("ada@example.com");
    expect(me).not.toHaveProperty("preferences");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("does not change availability when updating name only", async () => {
    prisma.user.update.mockResolvedValue({
      ...userRow,
      name: "Ada Lovelace",
      availability: "BUSY",
    });

    await service.updateProfile("user-1", { name: "Ada Lovelace" });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { name: "Ada Lovelace" },
    });
    expect(prisma.user.update.mock.calls[0][0].data).not.toHaveProperty("availability");
  });

  it("updates availability and notifies presence", async () => {
    const presence = {
      afterAvailabilityChange: jest.fn().mockResolvedValue(undefined),
    };
    service = new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      fakeAccessSettings(),
      fakeEmailCodes(),
      new PasswordHasher(),
      testThrottle(),
      presence as never,
    );
    prisma.user.update.mockResolvedValue({ ...userRow, availability: "AWAY" });

    const result = await service.updateAvailability("user-1", { availability: "AWAY" });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { availability: "AWAY" },
    });
    expect(result.availability).toBe("AWAY");
    expect(presence.afterAvailabilityChange).toHaveBeenCalledWith("user-1", "AWAY");
  });

  it("clears name when null", async () => {
    prisma.user.update.mockResolvedValue({ ...userRow, name: null });

    const result = await service.updateProfile("user-1", { name: null });

    expect(result.name).toBeNull();
  });

  it("me includes avatarUpdatedAt", async () => {
    const stamped = { ...userRow, avatarUpdatedAt: new Date("2026-02-01T00:00:00.000Z") };
    prisma.user.findUnique.mockResolvedValue(stamped);

    const result = await service.me("user-1");

    expect(result.avatarUpdatedAt).toEqual(stamped.avatarUpdatedAt);
    expect(result).not.toHaveProperty("passwordHash");
  });

  it("login creates a session and returns user without tokens", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow);
    sessions.create.mockResolvedValue({ rawToken: "raw-sid", sessionId: "sess-1" });
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest spy on CJS export
    const argon2 = require("argon2") as typeof Argon2;
    const verifyMock = jest.spyOn(argon2, "verify").mockResolvedValue(true);

    const issued = await service.login(
      { email: "ada@example.com", password: "password-123" },
      { userAgent: "ua" },
    );

    expect(issued.session).toEqual({
      user: expect.not.objectContaining({ passwordHash: expect.anything() }),
    });
    expect(issued.session.user.email).toBe("ada@example.com");
    expect(issued.session.user).not.toHaveProperty("preferences");
    expect(issued.rawToken).toBe("raw-sid");
    expect(issued.session).not.toHaveProperty("accessToken");
    expect(issued.session).not.toHaveProperty("refreshToken");
    expect(sessions.create).toHaveBeenCalledWith("user-1", { userAgent: "ua" });
    verifyMock.mockRestore();
  });

  it("rejects BOT login as invalid credentials", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...userRow,
      email: "hello@bot.example.com",
      role: "BOT",
    });
    await expect(
      service.login({ email: "hello@bot.example.com", password: "password-123" }, {}),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it("register creates a USER", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue(userRow);
    sessions.create.mockResolvedValue({ rawToken: "raw-sid", sessionId: "sess-1" });

    const issued = await service.register(
      { email: "ada@example.com", password: "password-123", name: "Ada" },
      {},
    );

    const createArg: unknown = (prisma.user.create.mock.calls as unknown[][])[0]?.[0];
    expect(createArg).toMatchObject({
      data: { email: "ada@example.com", name: "Ada" },
    });
    expect(issued.session.user.role).toBe("USER");
  });

  it("logout revokes the presented sid", async () => {
    sessions.revoke.mockResolvedValue(undefined);
    await service.logout("raw-sid");
    expect(sessions.revoke).toHaveBeenCalledWith("raw-sid");
  });
});

describe("AuthService changePassword", () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    passwordHistory: {
      findMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const sessions = {
    revokeOthers: jest.fn(),
  };

  const imageProcess = { process: jest.fn() };
  const storage = {
    putObject: jest.fn(),
    getObject: jest.fn(),
    deleteObject: jest.fn(),
  };

  let service: AuthService;
  let verifyMock: jest.SpyInstance;
  let hashMock: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest spy on CJS export
    const argon2 = require("argon2") as typeof Argon2;
    verifyMock = jest.spyOn(argon2, "verify");
    hashMock = jest.spyOn(argon2, "hash").mockResolvedValue("new-hash");
    prisma.user.findUnique.mockResolvedValue({ ...userRow, passwordHash: "old-hash" });
    prisma.user.update.mockResolvedValue({ ...userRow, passwordHash: "new-hash" });
    sessions.revokeOthers.mockResolvedValue(undefined);
    prisma.passwordHistory.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));

    service = serviceWith();
  });

  function serviceWith(policy: Partial<ResolvedSystemSettings<"security">> = {}) {
    return new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      fakeAccessSettings({}, policy),
      fakeEmailCodes(),
      new PasswordHasher(),
      testThrottle(),
    );
  }

  afterEach(() => {
    verifyMock.mockRestore();
    hashMock.mockRestore();
  });

  it("changes password and revokes other sessions", async () => {
    verifyMock.mockResolvedValue(true);

    await service.changePassword("user-1", "sess-keep", {
      currentPassword: "old-password-1",
      newPassword: "new-password-9",
    });

    expect(prisma.user.update).toHaveBeenCalled();
    expect(sessions.revokeOthers).toHaveBeenCalledWith("user-1", "sess-keep");
  });

  it("rejects wrong current password", async () => {
    verifyMock.mockResolvedValue(false);

    await expect(
      service.changePassword("user-1", "sess-keep", {
        currentPassword: "wrong",
        newPassword: "new-password-9",
      }),
    ).rejects.toMatchObject({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(sessions.revokeOthers).not.toHaveBeenCalled();
  });

  it("rejects missing session id before mutating", async () => {
    await expect(
      service.changePassword("user-1", "", {
        currentPassword: "old-password-1",
        newPassword: "new-password-9",
      }),
    ).rejects.toMatchObject({ code: ErrorCode.UNAUTHORIZED });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe("AuthService password policy", () => {
  const prisma = {
    user: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    passwordHistory: { findMany: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const sessions = { create: jest.fn(), revokeOthers: jest.fn() };
  let verifyMock: jest.SpyInstance;
  let hashMock: jest.SpyInstance;

  function serviceWith(policy: Partial<ResolvedSystemSettings<"security">> = {}) {
    return new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      { process: jest.fn() } as unknown as ImageProcessService,
      {} as unknown as StorageService,
      fakeAccessSettings({}, policy),
      fakeEmailCodes(),
      new PasswordHasher(),
      testThrottle(),
    );
  }

  const change = (service: AuthService, newPassword = "New-password-9") =>
    service.changePassword("user-1", "sess-keep", {
      currentPassword: "old-password-1",
      newPassword,
    });

  async function violations(promise: Promise<unknown>): Promise<string[]> {
    const error = (await promise.catch((caught: unknown) => caught)) as AppException;
    expect(error).toMatchObject({ code: ErrorCode.PASSWORD_POLICY_VIOLATION });
    return (error.fieldErrors ?? []).map((entry) => entry.message);
  }

  beforeEach(() => {
    jest.resetAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest spy on CJS export
    const argon2 = require("argon2") as typeof Argon2;
    verifyMock = jest.spyOn(argon2, "verify");
    hashMock = jest.spyOn(argon2, "hash").mockResolvedValue("new-hash");
    prisma.user.findUnique.mockResolvedValue({ ...userRow, passwordHash: "old-hash" });
    prisma.user.update.mockResolvedValue(userRow);
    prisma.passwordHistory.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
    sessions.revokeOthers.mockResolvedValue(undefined);
    sessions.create.mockResolvedValue({ rawToken: "raw", sessionId: "s1" });
  });

  afterEach(() => {
    verifyMock.mockRestore();
    hashMock.mockRestore();
  });

  describe("registration", () => {
    const register = (service: AuthService, password: string) =>
      service.register({ email: "ada@example.com", password }, {});

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(userRow);
    });

    it("lists every failed rule and creates nothing", async () => {
      const service = serviceWith({ passwordRequireDigit: true, passwordRequireSymbol: true });

      expect(await violations(register(service, "password"))).toEqual(["digit", "symbol"]);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("records the first history row with the user", async () => {
      await register(serviceWith({ passwordRequireDigit: true }), "password-1");

      expect(prisma.user.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          passwordHistories: { create: { passwordHash: "new-hash" } },
        }),
      });
    });

    it("returns the caller's expiry date", async () => {
      const issued = await register(serviceWith({ passwordExpiryDays: 90 }), "password-1");

      expect(issued.session.user.passwordExpiresAt).toEqual(new Date("2026-04-01T00:00:00.000Z"));
    });

    it("returns null when expiry is off", async () => {
      const issued = await register(serviceWith({ passwordExpiryDays: null }), "password-1");

      expect(issued.session.user.passwordExpiresAt).toBeNull();
    });
  });

  describe("password change", () => {
    it("checks the current password before the policy", async () => {
      verifyMock.mockResolvedValue(false);

      await expect(
        change(serviceWith({ passwordRequireSymbol: true }), "password1"),
      ).rejects.toMatchObject({ code: ErrorCode.AUTH_INVALID_CREDENTIALS });
      expect(prisma.passwordHistory.findMany).not.toHaveBeenCalled();
    });

    it("rejects a weak password without touching the hash or sessions", async () => {
      verifyMock.mockResolvedValue(true);

      expect(
        await violations(change(serviceWith({ passwordRequireUppercase: true }), "password-9")),
      ).toEqual(["uppercase"]);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(sessions.revokeOthers).not.toHaveBeenCalled();
    });

    it("rejects a password found in the newest history rows", async () => {
      prisma.passwordHistory.findMany.mockResolvedValue([{ passwordHash: "h-1" }]);
      verifyMock.mockResolvedValue(true);

      expect(await violations(change(serviceWith({ passwordHistoryCount: 3 })))).toEqual([
        "history",
      ]);
      expect(prisma.passwordHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-1" }, take: 3 }),
      );
    });

    it("accepts a password that is not in the window", async () => {
      prisma.passwordHistory.findMany.mockResolvedValue([{ passwordHash: "h-1" }]);
      verifyMock.mockImplementation((hash: string) => Promise.resolve(hash === "old-hash"));

      await change(serviceWith({ passwordHistoryCount: 2 }));

      expect(prisma.user.update).toHaveBeenCalled();
    });

    it("skips the history check when passwordHistoryCount is 0", async () => {
      verifyMock.mockResolvedValue(true);

      await change(serviceWith({ passwordHistoryCount: 0 }));

      expect(prisma.passwordHistory.findMany).not.toHaveBeenCalledWith(
        expect.objectContaining({ take: expect.anything() }),
      );
      expect(prisma.passwordHistory.create).toHaveBeenCalledWith({
        data: { userId: "user-1", passwordHash: "new-hash" },
      });
    });

    it("reports complexity and history failures together", async () => {
      prisma.passwordHistory.findMany.mockResolvedValue([{ passwordHash: "h-1" }]);
      verifyMock.mockResolvedValue(true);

      expect(
        await violations(change(serviceWith({ passwordRequireDigit: true }), "Password-without")),
      ).toEqual(["digit", "history"]);
    });

    it("writes hash, change time and history in one transaction and revokes other sessions", async () => {
      verifyMock.mockResolvedValue(true);
      const before = Date.now();

      await change(serviceWith());

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      const update = (
        prisma.user.update.mock.calls as [
          { data: { passwordHash: string; passwordChangedAt: Date } },
        ][]
      )[0][0];
      expect(update.data.passwordHash).toBe("new-hash");
      expect(update.data.passwordChangedAt.getTime()).toBeGreaterThanOrEqual(before);
      expect(prisma.passwordHistory.create).toHaveBeenCalledWith({
        data: { userId: "user-1", passwordHash: "new-hash" },
      });
      expect(sessions.revokeOthers).toHaveBeenCalledWith("user-1", "sess-keep");
    });

    it("prunes history beyond the newest 24 rows", async () => {
      verifyMock.mockResolvedValue(true);
      prisma.passwordHistory.findMany.mockResolvedValue([{ id: "old-1" }, { id: "old-2" }]);

      await change(serviceWith({ passwordHistoryCount: 0 }));

      expect(prisma.passwordHistory.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 24, where: { userId: "user-1" } }),
      );
      expect(prisma.passwordHistory.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ["old-1", "old-2"] } },
      });
    });

    it("does not delete when nothing is stale", async () => {
      verifyMock.mockResolvedValue(true);

      await change(serviceWith({ passwordHistoryCount: 0 }));

      expect(prisma.passwordHistory.deleteMany).not.toHaveBeenCalled();
    });
  });
});

describe("AuthService avatar", () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const sessions = {} as SessionService;
  const imageProcess: jest.Mocked<Pick<ImageProcessService, "process">> = {
    process: jest.fn(),
  };
  const storage: jest.Mocked<Pick<StorageService, "putObject" | "getObject" | "deleteObject">> = {
    putObject: jest.fn(),
    getObject: jest.fn(),
    deleteObject: jest.fn(),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prisma as unknown as PrismaService,
      sessions,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      fakeAccessSettings(),
      fakeEmailCodes(),
      new PasswordHasher(),
      testThrottle(),
    );
    storage.putObject.mockResolvedValue(undefined);
    storage.deleteObject.mockResolvedValue(undefined);
    imageProcess.process.mockResolvedValue([
      {
        name: "thumb",
        buffer: Buffer.from("t"),
        mimeType: "image/webp",
        byteSize: 1,
        width: 64,
        height: 64,
      },
      {
        name: "sm",
        buffer: Buffer.from("s"),
        mimeType: "image/webp",
        byteSize: 1,
        width: 256,
        height: 256,
      },
    ]);
  });

  it("uploads avatar variants and sets avatarUpdatedAt", async () => {
    const stamped = { ...userRow, avatarUpdatedAt: new Date("2026-03-01T00:00:00.000Z") };
    prisma.user.update.mockResolvedValue(stamped);

    const result = await service.uploadAvatar("user-1", pngPart());

    expect(imageProcess.process).toHaveBeenCalledWith(expect.any(Buffer), ["thumb", "sm"]);
    expect(storage.putObject).toHaveBeenCalledTimes(2);
    expect(result.avatarUpdatedAt).toEqual(stamped.avatarUpdatedAt);
  });

  it("rejects a missing avatar file without processing", async () => {
    await expect(service.uploadAvatar("user-1", undefined)).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_FAILED,
    });
    expect(imageProcess.process).not.toHaveBeenCalled();
  });

  it("does not bump avatarUpdatedAt when process fails", async () => {
    imageProcess.process.mockRejectedValue(
      new AppException(ErrorCode.IMAGE_PROCESS_FAILED, { detail: "bad" }),
    );

    await expect(service.uploadAvatar("user-1", pngPart())).rejects.toMatchObject({
      code: ErrorCode.IMAGE_PROCESS_FAILED,
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("reads own avatar when stamp is set", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...userRow,
      avatarUpdatedAt: new Date("2026-03-01T00:00:00.000Z"),
    });
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("webp")]),
      size: 4,
    });

    const result = await service.getAvatar("user-1", "sm");

    expect(result.contentType).toBe("image/webp");
    expect(result.byteSize).toBe(4);
    expect(result.cacheControl).toContain("private");
    expect(result.cacheControl).toContain("immutable");
    expect(result.etag).toBe('"2026-03-01T00:00:00.000Z"');
  });

  it("returns AVATAR_NOT_FOUND when stamp is null", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow);

    await expect(service.getAvatar("user-1", "sm")).rejects.toMatchObject({
      code: ErrorCode.AVATAR_NOT_FOUND,
    });
  });

  it("getUserAvatar reads another user's thumb", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...userRow,
      id: "user-2",
      avatarUpdatedAt: new Date("2026-03-01T00:00:00.000Z"),
    });
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("webp")]),
      size: 4,
    });

    const result = await service.getUserAvatar("user-2", "thumb");

    expect(result.contentType).toBe("image/webp");
    expect(storage.getObject).toHaveBeenCalledWith("users/user-2/avatar-thumb.webp");
  });

  it("getUserAvatar reads own sm by user id", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...userRow,
      avatarUpdatedAt: new Date("2026-03-01T00:00:00.000Z"),
    });
    storage.getObject.mockResolvedValue({
      body: Readable.from([Buffer.from("webp")]),
      size: 4,
    });

    const result = await service.getUserAvatar("user-1", "sm");

    expect(result.byteSize).toBe(4);
    expect(storage.getObject).toHaveBeenCalledWith("users/user-1/avatar-sm.webp");
  });

  it("getUserAvatar maps missing stamp to AVATAR_NOT_FOUND", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow);

    await expect(service.getUserAvatar("user-2", "thumb")).rejects.toMatchObject({
      code: ErrorCode.AVATAR_NOT_FOUND,
    });
  });

  it("getUserAvatar maps unknown user to AVATAR_NOT_FOUND", async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.getUserAvatar("missing", "thumb")).rejects.toMatchObject({
      code: ErrorCode.AVATAR_NOT_FOUND,
    });
  });

  it("deletes avatar objects and clears stamp", async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...userRow,
      avatarUpdatedAt: new Date("2026-03-01T00:00:00.000Z"),
    });
    prisma.user.update.mockResolvedValue({ ...userRow, avatarUpdatedAt: null });

    await service.deleteAvatar("user-1");

    expect(storage.deleteObject).toHaveBeenCalledWith("users/user-1/avatar-thumb.webp");
    expect(storage.deleteObject).toHaveBeenCalledWith("users/user-1/avatar-sm.webp");
  });
});

describe("AuthService email verification", () => {
  const pendingUser = { ...userRow, emailVerified: false };
  const tx = { user: { update: jest.fn() } };
  const prisma = {
    user: { findUnique: jest.fn() },
    $transaction: jest.fn((run: (client: typeof tx) => Promise<unknown>) => run(tx)),
  };
  const emailCodes = { issue: jest.fn(), check: jest.fn(), consume: jest.fn() };

  function build(
    options: { required?: boolean; mailEnabled?: boolean; throttle?: AuthThrottle } = {},
  ): AuthService {
    return new AuthService(
      prisma as unknown as PrismaService,
      {} as unknown as SessionService,
      {} as unknown as ImageProcessService,
      {} as unknown as StorageService,
      fakeAccessSettings(
        {},
        { emailVerificationRequired: options.required ?? true },
        { enabled: options.mailEnabled ?? true },
      ),
      emailCodes as never,
      new PasswordHasher(),
      options.throttle ?? testThrottle(),
    );
  }

  async function failVerifications(service: AuthService, count: number) {
    emailCodes.check.mockResolvedValue(false);
    for (let index = 0; index < count; index += 1) {
      await expect(service.confirmEmailVerification("user-1", "000000")).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
    }
    emailCodes.check.mockResolvedValue(true);
  }

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    );
    prisma.user.findUnique.mockResolvedValue(pendingUser);
    tx.user.update.mockResolvedValue({ ...pendingUser, emailVerified: true });
    emailCodes.check.mockResolvedValue(true);
    emailCodes.consume.mockResolvedValue(true);
  });

  describe("confirmEmailVerification", () => {
    it("marks the user verified in the same transaction that uses the code up", async () => {
      const user = await build().confirmEmailVerification("user-1", "123456");

      expect(emailCodes.check).toHaveBeenCalledWith("user-1", "EMAIL_VERIFICATION", "123456");
      expect(emailCodes.consume).toHaveBeenCalledWith("user-1", "EMAIL_VERIFICATION", "123456", tx);
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: { emailVerified: true },
      });
      expect(user).toMatchObject({ emailVerified: true, emailVerificationPending: false });
    });

    it("rejects a wrong code with EMAIL_CODE_INVALID and leaves the user pending", async () => {
      emailCodes.check.mockResolvedValue(false);

      await expect(build().confirmEmailVerification("user-1", "000000")).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
      expect(tx.user.update).not.toHaveBeenCalled();
    });

    it("rejects when another request used the code first", async () => {
      emailCodes.consume.mockResolvedValue(false);

      await expect(build().confirmEmailVerification("user-1", "123456")).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
      expect(tx.user.update).not.toHaveBeenCalled();
    });

    it.each([
      ["a verified user", { required: true, mailEnabled: true }, { emailVerified: true }],
      ["the setting off", { required: false, mailEnabled: true }, {}],
      ["mail off", { required: true, mailEnabled: false }, {}],
    ])("answers EMAIL_VERIFICATION_NOT_REQUIRED for %s", async (_name, options, userPatch) => {
      prisma.user.findUnique.mockResolvedValue({ ...pendingUser, ...userPatch });

      await expect(
        build(options).confirmEmailVerification("user-1", "123456"),
      ).rejects.toMatchObject({
        code: ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED,
      });
      expect(emailCodes.check).not.toHaveBeenCalled();
    });

    it("refuses even the correct code after 10 failed attempts across codes and keeps the user pending", async () => {
      const service = build();
      await failVerifications(service, 10);
      emailCodes.check.mockClear();

      await expect(service.confirmEmailVerification("user-1", "123456")).rejects.toMatchObject({
        code: ErrorCode.RATE_LIMITED,
      });
      expect(emailCodes.check).not.toHaveBeenCalled();
      expect(tx.user.update).not.toHaveBeenCalled();
    });

    it("gives back only the attempt of a successful confirmation", async () => {
      const service = build();
      await failVerifications(service, 9);
      await service.confirmEmailVerification("user-1", "123456");

      await failVerifications(service, 1);
      await expect(service.confirmEmailVerification("user-1", "123456")).rejects.toMatchObject({
        code: ErrorCode.RATE_LIMITED,
      });
    });

    it("counts nothing for a user who is not pending", async () => {
      const throttle = testThrottle();
      prisma.user.findUnique.mockResolvedValue({ ...pendingUser, emailVerified: true });
      for (let index = 0; index < 11; index += 1) {
        await expect(
          build({ throttle }).confirmEmailVerification("user-1", "123456"),
        ).rejects.toMatchObject({ code: ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED });
      }
      prisma.user.findUnique.mockResolvedValue(pendingUser);

      await expect(
        build({ throttle }).confirmEmailVerification("user-1", "123456"),
      ).resolves.toMatchObject({ emailVerified: true });
    });

    it("is not blocked by a capped password reset", async () => {
      const throttle = testThrottle();
      for (let index = 0; index < 10; index += 1) {
        await throttle.reservePasswordReset(pendingUser.email);
      }

      await expect(
        build({ throttle }).confirmEmailVerification("user-1", "123456"),
      ).resolves.toMatchObject({ emailVerified: true });
    });
  });

  describe("resendEmailVerification", () => {
    it("issues a verification code for a pending user", async () => {
      await build().resendEmailVerification("user-1");

      expect(emailCodes.issue).toHaveBeenCalledWith("user-1", "EMAIL_VERIFICATION");
    });

    it("passes the rate limit and mail errors through", async () => {
      emailCodes.issue.mockRejectedValue(new AppException(ErrorCode.RATE_LIMITED));

      await expect(build().resendEmailVerification("user-1")).rejects.toMatchObject({
        code: ErrorCode.RATE_LIMITED,
      });
    });

    it("answers EMAIL_VERIFICATION_NOT_REQUIRED and sends nothing when not pending", async () => {
      prisma.user.findUnique.mockResolvedValue({ ...pendingUser, emailVerified: true });

      await expect(build().resendEmailVerification("user-1")).rejects.toMatchObject({
        code: ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED,
      });
      expect(emailCodes.issue).not.toHaveBeenCalled();
    });
  });
});

describe("AuthService password reset", () => {
  const known = { id: "user-1", role: "USER" };
  const input = { email: "Ali@Acme.com", code: "123456", newPassword: "new-password-9" };
  const tx = {
    user: { update: jest.fn() },
    passwordHistory: { create: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const prisma = {
    user: { findUnique: jest.fn() },
    passwordHistory: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const sessions = { create: jest.fn(), revokeAll: jest.fn() };
  const emailCodes = { issue: jest.fn(), check: jest.fn(), consume: jest.fn() };
  let hashMock: jest.SpyInstance;

  function build(
    options: { mailEnabled?: boolean; policy?: Partial<ResolvedSystemSettings<"security">> } = {},
  ): AuthService {
    return new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      {} as unknown as ImageProcessService,
      {} as unknown as StorageService,
      fakeAccessSettings({}, options.policy, { enabled: options.mailEnabled ?? true }),
      emailCodes as never,
      new PasswordHasher(),
      testThrottle(),
    );
  }

  const flush = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => {
    jest.resetAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest spy on CJS export
    hashMock = jest.spyOn(require("argon2") as typeof Argon2, "hash").mockResolvedValue("new-hash");
    prisma.user.findUnique.mockResolvedValue(known);
    prisma.passwordHistory.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((run: (client: typeof tx) => unknown) => run(tx));
    tx.passwordHistory.findMany.mockResolvedValue([]);
    emailCodes.issue.mockResolvedValue(true);
    emailCodes.check.mockResolvedValue(true);
    emailCodes.consume.mockResolvedValue(true);
    sessions.revokeAll.mockResolvedValue(undefined);
  });

  afterEach(() => {
    hashMock.mockRestore();
  });

  describe("requestPasswordReset", () => {
    it("fails with MAIL_DISABLED before looking the address up", async () => {
      await expect(
        build({ mailEnabled: false }).requestPasswordReset(input.email),
      ).rejects.toMatchObject({
        code: ErrorCode.MAIL_DISABLED,
      });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it("issues a reset code for a registered address, matched in lower case", async () => {
      await build().requestPasswordReset(input.email);

      expect(prisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: "ali@acme.com" } }),
      );
      expect(emailCodes.issue).toHaveBeenCalledWith("user-1", "PASSWORD_RESET");
    });

    it.each([
      ["an unknown address", null],
      ["a BOT", { id: "bot-1", role: "BOT" }],
    ])("resolves quietly and issues nothing for %s", async (_name, row) => {
      prisma.user.findUnique.mockResolvedValue(row);

      await expect(build().requestPasswordReset(input.email)).resolves.toBeUndefined();
      expect(emailCodes.issue).not.toHaveBeenCalled();
    });

    it.each([
      ["a refused resend", new AppException(ErrorCode.RATE_LIMITED)],
      ["an SMTP failure", new AppException(ErrorCode.MAIL_SEND_FAILED)],
      ["an unexpected error", new Error("boom")],
    ])("resolves the same way after %s", async (_name, failure) => {
      emailCodes.issue.mockRejectedValue(failure);

      await expect(build().requestPasswordReset(input.email)).resolves.toBeUndefined();
      await flush();
    });

    it("does not wait for the email to be delivered", async () => {
      emailCodes.issue.mockReturnValue(new Promise(() => undefined));

      await expect(build().requestPasswordReset(input.email)).resolves.toBeUndefined();
    });
  });

  describe("confirmPasswordReset", () => {
    it("sets the password, verifies the email and signs the user out everywhere", async () => {
      await build().confirmPasswordReset(input);

      expect(emailCodes.check).toHaveBeenCalledWith("user-1", "PASSWORD_RESET", "123456");
      expect(emailCodes.consume).toHaveBeenCalledWith("user-1", "PASSWORD_RESET", "123456", tx);
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: "user-1" },
        data: {
          emailVerified: true,
          passwordHash: "new-hash",
          passwordChangedAt: expect.any(Date) as Date,
        },
      });
      expect(tx.passwordHistory.create).toHaveBeenCalledWith({
        data: { userId: "user-1", passwordHash: "new-hash" },
      });
      expect(sessions.revokeAll).toHaveBeenCalledWith("user-1");
      expect(sessions.create).not.toHaveBeenCalled();
    });

    it("fails with MAIL_DISABLED while mail is off", async () => {
      await expect(build({ mailEnabled: false }).confirmPasswordReset(input)).rejects.toMatchObject(
        {
          code: ErrorCode.MAIL_DISABLED,
        },
      );
    });

    it.each([
      ["an unknown address", null],
      ["a BOT", { id: "bot-1", role: "BOT" }],
    ])("answers EMAIL_CODE_INVALID for %s without checking a code", async (_name, row) => {
      prisma.user.findUnique.mockResolvedValue(row);

      await expect(build().confirmPasswordReset(input)).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
      expect(emailCodes.check).not.toHaveBeenCalled();
    });

    it("answers EMAIL_CODE_INVALID for a wrong code and looks at nothing else", async () => {
      emailCodes.check.mockResolvedValue(false);

      await expect(build().confirmPasswordReset(input)).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
      expect(prisma.passwordHistory.findMany).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("rejects a weak password without using the code up", async () => {
      await expect(
        build({ policy: { passwordMinLength: 20 } }).confirmPasswordReset(input),
      ).rejects.toMatchObject({ code: ErrorCode.PASSWORD_POLICY_VIOLATION });
      expect(emailCodes.consume).not.toHaveBeenCalled();
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(sessions.revokeAll).not.toHaveBeenCalled();
    });

    it("answers EMAIL_CODE_INVALID when another request used the code first", async () => {
      emailCodes.consume.mockResolvedValue(false);

      await expect(build().confirmPasswordReset(input)).rejects.toMatchObject({
        code: ErrorCode.EMAIL_CODE_INVALID,
      });
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(sessions.revokeAll).not.toHaveBeenCalled();
    });
  });
});
