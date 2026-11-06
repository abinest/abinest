import {
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_PREFERENCE_KEYS,
  defaultNotificationPreferences,
} from "@app/contracts";

import { type PrismaService } from "../prisma/prisma.service";

import { UserPreferencesService } from "./user-preferences.service";

jest.mock("../prisma/prisma.service", () => ({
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

    await expect(service.resolve("user-1")).resolves.toEqual(defaultNotificationPreferences);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("returns a stored sound mode", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "SILENT" },
    ]);

    const bag = await service.resolve("user-1");

    expect(bag.notificationSound).toBe("SILENT");
    expect(bag.notificationSoundId).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
    expect(bag.mentionSoundId).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("falls back an orphan sound id on read", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "retired-tone" },
    ]);

    const bag = await service.resolve("user-1");

    expect(bag.notificationSoundId).toBe(DEFAULT_NOTIFICATION_SOUND_ID);
  });

  it("upserts only the patched key", async () => {
    prisma.userPreference.findMany.mockResolvedValue([
      { key: NOTIFICATION_PREFERENCE_KEYS.soundMode, value: "MENTIONS" },
      { key: NOTIFICATION_PREFERENCE_KEYS.soundId, value: "bounce" },
    ]);

    const bag = await service.applyPatch("user-1", { notificationSound: "MENTIONS" });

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
    expect(bag.notificationSound).toBe("MENTIONS");
    expect(bag.notificationSoundId).toBe("bounce");
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
