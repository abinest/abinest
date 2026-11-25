import {
  APPEARANCE_PREFERENCE_KEYS,
  type AuthUser,
  DEFAULT_NOTIFICATION_SOUND_ID,
  ErrorCode,
  NOTIFICATION_PREFERENCE_KEYS,
  PREFERENCE_KEYS,
  SYSTEM_PREFERENCE_KEY_LIST,
  SYSTEM_PREFERENCE_KEYS,
  defaultUserPreferences,
} from "@abinest/contracts";

import { UserPreferencesService } from "../../src/preferences/user-preferences.service";
import { type PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("UserPreferencesService", () => {
  const prisma = {
    user: { update: jest.fn() },
    userPreference: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
  };

  const service = new UserPreferencesService(prisma as unknown as PrismaService);
  const user: AuthUser = { userId: "user-1", email: "ada@example.com", role: "USER" };
  const admin: AuthUser = { userId: "admin-1", email: "admin@example.com", role: "ADMIN" };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.userPreference.upsert.mockResolvedValue({});
  });

  it("resolves missing keys to ALL and the catalog default", async () => {
    prisma.userPreference.findMany.mockResolvedValue([]);

    await expect(service.resolve(user)).resolves.toEqual(defaultUserPreferences);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("returns a stored sound mode", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "SILENT" },
    ]);

    const bag = await service.resolve(user);

    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundMode]).toBe("SILENT");
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("falls back an orphan sound id on read", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "retired-tone" },
    ]);

    const bag = await service.resolve(user);

    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("upserts only the patched key", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "MENTIONS" },
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "bounce" },
    ]);

    const bag = await service.applyPatch(user, {
      [NOTIFICATION_PREFERENCE_KEYS.soundMode]: "MENTIONS",
    });

    expect(prisma.userPreference.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
      where: {
        userId_key: { userId: "user-1", key: NOTIFICATION_PREFERENCE_KEYS.soundMode },
      },
      create: {
        userId: "user-1",
        key: NOTIFICATION_PREFERENCE_KEYS.soundMode,
        value: "MENTIONS",
      },
      update: { value: "MENTIONS" },
    });
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundMode]).toBe("MENTIONS");
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundId]).toBe("bounce");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  describe("system keys", () => {
    const key = SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion;

    it("never loads or returns them for a regular user", async () => {
      prisma.userPreference.findMany.mockResolvedValue([]);

      const resolved = await service.resolve(user);

      expect(resolved).not.toHaveProperty(key);
      expect(prisma.userPreference.findMany).toHaveBeenCalledWith({
        where: { userId: "user-1", key: { in: [...PREFERENCE_KEYS] } },
        select: { key: true, value: true },
      });
    });

    it("loads them for an admin and defaults to null", async () => {
      prisma.userPreference.findMany.mockResolvedValue([]);

      const resolved = await service.resolve(admin);

      expect(resolved).toEqual({ ...defaultUserPreferences, [key]: null });
      expect(prisma.userPreference.findMany).toHaveBeenCalledWith({
        where: {
          userId: "admin-1",
          key: { in: [...PREFERENCE_KEYS, ...SYSTEM_PREFERENCE_KEY_LIST] },
        },
        select: { key: true, value: true },
      });
    });

    it("returns an admin's stored stable version", async () => {
      prisma.userPreference.findMany.mockResolvedValue([{ key, value: "1.4.0" }]);

      const resolved = await service.resolve(admin);

      expect(resolved[key]).toBe("1.4.0");
    });

    it.each([42, "latest", "1.4.0-rc.1", null])(
      "resolves corrupt value %p to null",
      async (value) => {
        prisma.userPreference.findMany.mockResolvedValue([{ key, value }]);

        const resolved = await service.resolve(admin);

        expect(resolved[key]).toBeNull();
      },
    );

    it("upserts only the dismissed version for an admin", async () => {
      prisma.userPreference.findMany.mockResolvedValue([
        { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "SILENT" },
        { key, value: "1.4.0" },
      ]);

      const bag = await service.applyPatch(admin, { [key]: "1.4.0" });

      expect(prisma.userPreference.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
        where: { userId_key: { userId: "admin-1", key } },
        create: { userId: "admin-1", key, value: "1.4.0" },
        update: { value: "1.4.0" },
      });
      expect(bag[key]).toBe("1.4.0");
      expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundMode]).toBe("SILENT");
    });

    it("refuses a regular user's mixed patch with AUTH_INSUFFICIENT_ROLE and writes nothing", async () => {
      await expect(
        service.applyPatch(user, {
          [NOTIFICATION_PREFERENCE_KEYS.soundMode]: "SILENT",
          [key]: "1.4.0",
        }),
      ).rejects.toMatchObject({ code: ErrorCode.AUTH_INSUFFICIENT_ROLE });
      expect(prisma.userPreference.upsert).not.toHaveBeenCalled();
    });
  });

  it("keeps an unsaved theme null and upserts a chosen locale", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: APPEARANCE_PREFERENCE_KEYS.locale, value: "tr" },
    ]);

    const resolved = await service.resolve(user);
    expect(resolved[APPEARANCE_PREFERENCE_KEYS.theme]).toBeNull();
    expect(resolved[APPEARANCE_PREFERENCE_KEYS.locale]).toBe("tr");

    prisma.userPreference.findMany.mockResolvedValue([
      { key: APPEARANCE_PREFERENCE_KEYS.theme, value: "dark" },
      { key: APPEARANCE_PREFERENCE_KEYS.locale, value: "tr" },
    ]);

    const bag = await service.applyPatch(user, {
      [APPEARANCE_PREFERENCE_KEYS.theme]: "dark",
    });

    expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
      where: {
        userId_key: { userId: "user-1", key: APPEARANCE_PREFERENCE_KEYS.theme },
      },
      create: {
        userId: "user-1",
        key: APPEARANCE_PREFERENCE_KEYS.theme,
        value: "dark",
      },
      update: { value: "dark" },
    });
    expect(bag[APPEARANCE_PREFERENCE_KEYS.theme]).toBe("dark");
    expect(bag[APPEARANCE_PREFERENCE_KEYS.locale]).toBe("tr");
  });
});
