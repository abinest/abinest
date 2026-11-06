import { Readable } from "node:stream";

import {
  AVATAR_MAX_BYTE_SIZE,
  defaultNotificationPreferences,
  defaultStatusForCode,
  ErrorCode,
} from "@app/contracts";

import { AppException } from "../common/errors/app.exception";
import { type ImageProcessService } from "../image-process/image-process.service";
import { type UserPreferencesService } from "../preferences/user-preferences.service";
import { type PrismaService } from "../prisma/prisma.service";
import { type StorageService } from "../storage/storage.types";

import { AuthService, type UploadedAvatarPart } from "./auth.service";
import { type SessionService } from "./session.service";

function preferencesDouble(): jest.Mocked<Pick<UserPreferencesService, "resolve" | "applyPatch">> {
  return {
    resolve: jest.fn().mockResolvedValue({ ...defaultNotificationPreferences }),
    applyPatch: jest.fn().mockResolvedValue({ ...defaultNotificationPreferences }),
  };
}

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

const userRow = {
  id: "user-1",
  email: "ada@example.com",
  passwordHash: "hash",
  name: "Ada",
  role: "USER" as const,
  emailVerified: false,
  avatarUpdatedAt: null as Date | null,
  availability: "AVAILABLE" as const,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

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
  let preferences: ReturnType<typeof preferencesDouble>;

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
    preferences = preferencesDouble();
    service = new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      preferences as unknown as UserPreferencesService,
    );
    storage.putObject.mockResolvedValue({ key: "k" });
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
    expect(result.preferences).toEqual(defaultNotificationPreferences);
    expect(preferences.applyPatch).not.toHaveBeenCalled();
  });

  it("returns the resolved bag from me and preferences patch without a name write", async () => {
    prisma.user.findUnique.mockResolvedValue(userRow);
    preferences.applyPatch.mockResolvedValue({
      ...defaultNotificationPreferences,
      notificationSound: "SILENT",
    });

    const me = await service.me("user-1");
    expect(me.preferences).toEqual(defaultNotificationPreferences);

    const patched = await service.updatePreferences("user-1", { notificationSound: "SILENT" });
    expect(preferences.applyPatch).toHaveBeenCalledWith("user-1", { notificationSound: "SILENT" });
    expect(patched.preferences.notificationSound).toBe("SILENT");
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
      preferences as unknown as UserPreferencesService,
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
    const argon2 = require("argon2") as typeof import("argon2");
    const verifyMock = jest.spyOn(argon2, "verify").mockResolvedValue(true);

    const issued = await service.login(
      { email: "ada@example.com", password: "password-123" },
      { userAgent: "ua" },
    );

    expect(issued.session).toEqual({
      user: expect.not.objectContaining({ passwordHash: expect.anything() }),
    });
    expect(issued.session.user.email).toBe("ada@example.com");
    expect(issued.session.user.preferences).toEqual(defaultNotificationPreferences);
    expect(issued.rawToken).toBe("raw-sid");
    expect(issued.session).not.toHaveProperty("accessToken");
    expect(issued.session).not.toHaveProperty("refreshToken");
    expect(sessions.create).toHaveBeenCalledWith("user-1", { userAgent: "ua" });
    verifyMock.mockRestore();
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
    const argon2 = require("argon2") as typeof import("argon2");
    verifyMock = jest.spyOn(argon2, "verify");
    hashMock = jest.spyOn(argon2, "hash").mockResolvedValue("new-hash");
    prisma.user.findUnique.mockResolvedValue({ ...userRow, passwordHash: "old-hash" });
    prisma.user.update.mockResolvedValue({ ...userRow, passwordHash: "new-hash" });
    sessions.revokeOthers.mockResolvedValue(undefined);

    service = new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      preferencesDouble() as unknown as UserPreferencesService,
    );
  });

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
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      storage as unknown as StorageService,
      preferencesDouble() as unknown as UserPreferencesService,
    );
    storage.putObject.mockResolvedValue({ key: "k" });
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

  it("rejects disallowed mime type", async () => {
    await expect(
      service.uploadAvatar("user-1", pngPart({ mimetype: "application/pdf" })),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
    expect(imageProcess.process).not.toHaveBeenCalled();
  });

  it("rejects oversize avatar", async () => {
    await expect(
      service.uploadAvatar("user-1", pngPart({ size: AVATAR_MAX_BYTE_SIZE + 1 })),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_FAILED });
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
      metadata: {
        key: "users/user-1/avatar-sm.webp",
        size: 4,
        metadata: {},
      },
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
      metadata: {
        key: "users/user-2/avatar-thumb.webp",
        size: 4,
        metadata: {},
      },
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
      metadata: {
        key: "users/user-1/avatar-sm.webp",
        size: 4,
        metadata: {},
      },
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

  it("getUserAvatar fails when storage is unavailable", async () => {
    const withoutStorage = new AuthService(
      prisma as unknown as PrismaService,
      sessions as unknown as SessionService,
      imageProcess as unknown as ImageProcessService,
      undefined,
      preferencesDouble() as unknown as UserPreferencesService,
    );

    await expect(withoutStorage.getUserAvatar("user-1", "thumb")).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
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
