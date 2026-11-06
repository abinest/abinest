import {
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_PREFERENCE_KEYS,
  NOTIFICATION_SOUND_IDS,
  type NotificationPreferences,
  type NotificationSoundId,
  type NotificationSoundMode,
  type UpdatePreferencesInput,
  defaultNotificationPreferences,
} from "@app/contracts";
import { Injectable } from "@nestjs/common";

import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

const SOUND_IDS = new Set<string>(NOTIFICATION_SOUND_IDS);

function asMode(value: Prisma.JsonValue | undefined): NotificationSoundMode {
  if (value === "ALL" || value === "MENTIONS" || value === "SILENT") {
    return value;
  }
  return defaultNotificationPreferences.notificationSound;
}

function asSound(value: Prisma.JsonValue | undefined): NotificationSoundId {
  if (typeof value === "string" && SOUND_IDS.has(value)) {
    return value as NotificationSoundId;
  }
  return DEFAULT_NOTIFICATION_SOUND_ID;
}

export function bagFromRows(
  rows: { key: string; value: Prisma.JsonValue }[],
): NotificationPreferences {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    notificationSound: asMode(byKey.get(NOTIFICATION_PREFERENCE_KEYS.soundMode)),
    notificationSoundId: asSound(byKey.get(NOTIFICATION_PREFERENCE_KEYS.soundId)),
    mentionSoundId: asSound(byKey.get(NOTIFICATION_PREFERENCE_KEYS.mentionSoundId)),
  };
}

@Injectable()
export class UserPreferencesService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(userId: string): Promise<NotificationPreferences> {
    const rows = await this.prisma.userPreference.findMany({
      where: { userId },
      select: { key: true, value: true },
    });
    return bagFromRows(rows);
  }

  async applyPatch(
    userId: string,
    patch: UpdatePreferencesInput,
  ): Promise<NotificationPreferences> {
    if (patch.notificationSound !== undefined) {
      await this.upsert(userId, NOTIFICATION_PREFERENCE_KEYS.soundMode, patch.notificationSound);
    }
    if (patch.notificationSoundId !== undefined) {
      await this.upsert(userId, NOTIFICATION_PREFERENCE_KEYS.soundId, patch.notificationSoundId);
    }
    if (patch.mentionSoundId !== undefined) {
      await this.upsert(userId, NOTIFICATION_PREFERENCE_KEYS.mentionSoundId, patch.mentionSoundId);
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
