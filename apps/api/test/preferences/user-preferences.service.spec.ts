import {
  APPEARANCE_PREFERENCE_KEYS,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_PREFERENCE_KEYS,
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

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.userPreference.upsert.mockResolvedValue({});
  });

  it("resolves missing keys to ALL and the catalog default", async () => {
    prisma.userPreference.findMany.mockResolvedValue([]);

    await expect(service.resolve("user-1")).resolves.toEqual(defaultUserPreferences);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("returns a stored sound mode", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "SILENT" },
    ]);

    const bag = await service.resolve("user-1");

    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundMode]).toBe("SILENT");
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
    expect(bag[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("falls back an orphan sound id on read", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "retired-tone" },
    ]);

    const bag = await service.resolve("user-1");

    expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundId]).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("upserts only the patched key", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "MENTIONS" },
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "bounce" },
    ]);

    const bag = await service.applyPatch("user-1", {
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

  describe("dismissed update version", () => {
    const key = SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion;

    it("resolves to null without a row", async () => {
      prisma.userPreference.findMany.mockResolvedValue([]);

      const resolved = await service.resolve("user-1");

      expect(resolved[key]).toBeNull();
    });

    it("returns a stored stable version", async () => {
      prisma.userPreference.findMany.mockResolvedValue([{ key, value: "1.4.0" }]);

      const resolved = await service.resolve("user-1");

      expect(resolved[key]).toBe("1.4.0");
    });

    it.each([42, "latest", "1.4.0-rc.1", null])(
      "resolves corrupt value %p to null",
      async (value) => {
        prisma.userPreference.findMany.mockResolvedValue([{ key, value }]);

        const resolved = await service.resolve("user-1");

        expect(resolved[key]).toBeNull();
      },
    );

    it("upserts only that key and leaves other rows alone", async () => {
      prisma.userPreference.findMany.mockResolvedValue([
        { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "SILENT" },
        { key, value: "1.4.0" },
      ]);

      const bag = await service.applyPatch("user-1", { [key]: "1.4.0" });

      expect(prisma.userPreference.upsert).toHaveBeenCalledTimes(1);
      expect(prisma.userPreference.upsert).toHaveBeenCalledWith({
        where: { userId_key: { userId: "user-1", key } },
        create: { userId: "user-1", key, value: "1.4.0" },
        update: { value: "1.4.0" },
      });
      expect(bag[key]).toBe("1.4.0");
      expect(bag[NOTIFICATION_PREFERENCE_KEYS.soundMode]).toBe("SILENT");
    });
  });

  it("keeps an unsaved theme null and upserts a chosen locale", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: APPEARANCE_PREFERENCE_KEYS.locale, value: "tr" },
    ]);

    const resolved = await service.resolve("user-1");
    expect(resolved[APPEARANCE_PREFERENCE_KEYS.theme]).toBeNull();
    expect(resolved[APPEARANCE_PREFERENCE_KEYS.locale]).toBe("tr");

    prisma.userPreference.findMany.mockResolvedValue([
      { key: APPEARANCE_PREFERENCE_KEYS.theme, value: "dark" },
      { key: APPEARANCE_PREFERENCE_KEYS.locale, value: "tr" },
    ]);

    const bag = await service.applyPatch("user-1", {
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
