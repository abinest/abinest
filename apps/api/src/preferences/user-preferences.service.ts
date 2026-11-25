import {
  APPEARANCE_PREFERENCE_KEYS,
  type AppearanceLocale,
  type AppearanceTheme,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_PREFERENCE_KEYS,
  NOTIFICATION_SOUND_IDS,
  PREFERENCE_KEYS,
  SYSTEM_PREFERENCE_KEYS,
  type NotificationSoundId,
  type NotificationSoundMode,
  type StableVersion,
  type UpdatePreferencesInput,
  type UserPreferences,
  defaultUserPreferences,
  stableVersionSchema,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

const SOUND_IDS = new Set<string>(NOTIFICATION_SOUND_IDS);

function asMode(value: Prisma.JsonValue | undefined): NotificationSoundMode {
  if (value === "ALL" || value === "MENTIONS" || value === "SILENT") {
    return value;
  }
  return defaultUserPreferences[NOTIFICATION_PREFERENCE_KEYS.soundMode];
}

function asSound(value: Prisma.JsonValue | undefined): NotificationSoundId {
  if (typeof value === "string" && SOUND_IDS.has(value)) {
    return value as NotificationSoundId;
  }
  return DEFAULT_NOTIFICATION_SOUND_ID;
}

function asTheme(value: Prisma.JsonValue | undefined): AppearanceTheme | null {
  if (value === "light" || value === "dark") {
    return value;
  }
  return null;
}

function asLocale(value: Prisma.JsonValue | undefined): AppearanceLocale | null {
  if (value === "en" || value === "tr") {
    return value;
  }
  return null;
}

function asVersion(value: Prisma.JsonValue | undefined): StableVersion | null {
  const parsed = stableVersionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function preferencesFromRows(
  rows: { key: string; value: Prisma.JsonValue }[],
): UserPreferences {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    [APPEARANCE_PREFERENCE_KEYS.theme]: asTheme(byKey.get(APPEARANCE_PREFERENCE_KEYS.theme)),
    [APPEARANCE_PREFERENCE_KEYS.locale]: asLocale(byKey.get(APPEARANCE_PREFERENCE_KEYS.locale)),
    [NOTIFICATION_PREFERENCE_KEYS.soundMode]: asMode(
      byKey.get(NOTIFICATION_PREFERENCE_KEYS.soundMode),
    ),
    [NOTIFICATION_PREFERENCE_KEYS.soundId]: asSound(
      byKey.get(NOTIFICATION_PREFERENCE_KEYS.soundId),
    ),
    [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: asSound(
      byKey.get(NOTIFICATION_PREFERENCE_KEYS.mentionSoundId),
    ),
    [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: asVersion(
      byKey.get(SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion),
    ),
  };
}

@Injectable()
export class UserPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(userId: string): Promise<UserPreferences> {
    const rows = await this.prisma.userPreference.findMany({
      where: { userId },
      select: { key: true, value: true },
    });
    return preferencesFromRows(rows);
  }

  async applyPatch(userId: string, patch: UpdatePreferencesInput): Promise<UserPreferences> {
    for (const key of PREFERENCE_KEYS) {
      const value = patch[key];
      if (value !== undefined) {
        await this.upsert(userId, key, value);
      }
    }
    return this.resolve(userId);
  }

  private upsert(userId: string, key: string, value: string) {
    return this.prisma.userPreference.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, value },
      update: { value },
    });
  }
}
