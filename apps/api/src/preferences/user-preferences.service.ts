import {
  APPEARANCE_PREFERENCE_KEYS,
  type AuthUser,
  type AppearanceLocale,
  type AppearanceTheme,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_PREFERENCE_KEYS,
  NOTIFICATION_SOUND_IDS,
  ErrorCode,
  PREFERENCE_KEYS,
  SYSTEM_PREFERENCE_KEY_LIST,
  SYSTEM_PREFERENCE_KEYS,
  type NotificationSoundId,
  type NotificationSoundMode,
  type StableVersion,
  type UpdatePreferencesInput,
  type UserPreferences,
  defaultUserPreferences,
  isSystemPreferenceKey,
  stableVersionSchema,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { hasRequiredUserRole } from "../auth/roles/role-hierarchy";
import { AppException } from "../common/errors/app.exception";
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
  };
}

/** Adds the system fields an admin document carries; never called for other roles. */
function withSystemFields(
  preferences: UserPreferences,
  rows: { key: string; value: Prisma.JsonValue }[],
): UserPreferences {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    ...preferences,
    [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: asVersion(
      byKey.get(SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion),
    ),
  };
}

function isAdmin(user: AuthUser): boolean {
  return hasRequiredUserRole(user.role, ["ADMIN"]);
}

/**
 * System keys are filtered by role here rather than by a route guard, so every caller of the
 * service gets the same rule: only admins read or write them.
 */
@Injectable()
export class UserPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(user: AuthUser): Promise<UserPreferences> {
    const admin = isAdmin(user);
    const keys: readonly string[] = admin
      ? [...PREFERENCE_KEYS, ...SYSTEM_PREFERENCE_KEY_LIST]
      : PREFERENCE_KEYS;
    const rows = await this.prisma.userPreference.findMany({
      where: { userId: user.userId, key: { in: [...keys] } },
      select: { key: true, value: true },
    });
    const preferences = preferencesFromRows(rows);
    return admin ? withSystemFields(preferences, rows) : preferences;
  }

  async applyPatch(user: AuthUser, patch: UpdatePreferencesInput): Promise<UserPreferences> {
    const admin = isAdmin(user);
    if (!admin && Object.keys(patch).some(isSystemPreferenceKey)) {
      throw new AppException(ErrorCode.AUTH_INSUFFICIENT_ROLE, {
        detail: "System preferences can be changed by admins only.",
      });
    }
    const keys: readonly (keyof UpdatePreferencesInput)[] = admin
      ? [...PREFERENCE_KEYS, ...SYSTEM_PREFERENCE_KEY_LIST]
      : PREFERENCE_KEYS;
    for (const key of keys) {
      const value = patch[key];
      if (value !== undefined) {
        await this.upsert(user.userId, key, value);
      }
    }
    return this.resolve(user);
  }

  private upsert(userId: string, key: string, value: string) {
    return this.prisma.userPreference.upsert({
      where: { userId_key: { userId, key } },
      create: { userId, key, value },
      update: { value },
    });
  }
}
