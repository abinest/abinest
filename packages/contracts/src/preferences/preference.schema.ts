import { z } from "zod";

import { stableVersionSchema } from "../system/update-status.schema";

/** Closed catalog served from `apps/panel/public/sounds/<id>.mp3`. */
export const NOTIFICATION_SOUND_IDS = [
  "bounce",
  "buton",
  "cash",
  "connect",
  "glass",
  "pop",
] as const;

export const notificationSoundIdSchema = z.enum(NOTIFICATION_SOUND_IDS);

export type NotificationSoundId = z.infer<typeof notificationSoundIdSchema>;

export const DEFAULT_NOTIFICATION_SOUND_ID: NotificationSoundId = "pop";

export const notificationSoundCatalog = NOTIFICATION_SOUND_IDS.map((id) => ({
  id,
  file: `/sounds/${id}.mp3` as const,
}));

export type NotificationSoundCatalogEntry = (typeof notificationSoundCatalog)[number];

export const notificationSoundModeSchema = z.enum(["ALL", "MENTIONS", "SILENT"]);

export type NotificationSoundMode = z.infer<typeof notificationSoundModeSchema>;

/** Leaf keys stored in `user_preferences`. Availability stays on the user row. */
export const NOTIFICATION_PREFERENCE_KEYS = {
  soundMode: "notifications.soundMode",
  soundId: "notifications.soundId",
  mentionSoundId: "notifications.mentionSoundId",
} as const;

export const appearanceThemeSchema = z.enum(["light", "dark"]);

export type AppearanceTheme = z.infer<typeof appearanceThemeSchema>;

export const appearanceLocaleSchema = z.enum(["en", "tr"]);

export type AppearanceLocale = z.infer<typeof appearanceLocaleSchema>;

/** Account appearance. Missing rows stay null so the client keeps its local choice. */
export const APPEARANCE_PREFERENCE_KEYS = {
  theme: "appearance.theme",
  locale: "appearance.locale",
} as const;

/**
 * Admin-only keys. The service returns and accepts them for ADMIN callers only, and the
 * Preferences page never renders them.
 */
export const SYSTEM_PREFERENCE_KEYS = {
  dismissedUpdateVersion: "system.dismissedUpdateVersion",
} as const;

export const SYSTEM_PREFERENCE_KEY_LIST = [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion] as const;

export function isSystemPreferenceKey(key: string): boolean {
  return key.startsWith("system.");
}

/** User-editable keys. System keys are deliberately excluded. */
export const PREFERENCE_KEYS = [
  APPEARANCE_PREFERENCE_KEYS.theme,
  APPEARANCE_PREFERENCE_KEYS.locale,
  NOTIFICATION_PREFERENCE_KEYS.soundMode,
  NOTIFICATION_PREFERENCE_KEYS.soundId,
  NOTIFICATION_PREFERENCE_KEYS.mentionSoundId,
] as const;

export const notificationPreferenceKeySchema = z.enum([
  NOTIFICATION_PREFERENCE_KEYS.soundMode,
  NOTIFICATION_PREFERENCE_KEYS.soundId,
  NOTIFICATION_PREFERENCE_KEYS.mentionSoundId,
]);

export type NotificationPreferenceKey = z.infer<typeof notificationPreferenceKeySchema>;

/**
 * Caller preferences keyed by the stored preference key.
 * Notification keys are filled with defaults. Appearance keys stay null until saved.
 * System keys are present only for admins.
 * This document is not part of `GET /auth/me`.
 */
export const userPreferencesSchema = z
  .object({
    [APPEARANCE_PREFERENCE_KEYS.theme]: appearanceThemeSchema.nullable(),
    [APPEARANCE_PREFERENCE_KEYS.locale]: appearanceLocaleSchema.nullable(),
    [NOTIFICATION_PREFERENCE_KEYS.soundMode]: notificationSoundModeSchema,
    [NOTIFICATION_PREFERENCE_KEYS.soundId]: notificationSoundIdSchema,
    [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: notificationSoundIdSchema,
    [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: stableVersionSchema.nullable().optional(),
  })
  .strict();

export type UserPreferences = z.infer<typeof userPreferencesSchema>;

export const defaultUserPreferences: UserPreferences = {
  [APPEARANCE_PREFERENCE_KEYS.theme]: null,
  [APPEARANCE_PREFERENCE_KEYS.locale]: null,
  [NOTIFICATION_PREFERENCE_KEYS.soundMode]: "ALL",
  [NOTIFICATION_PREFERENCE_KEYS.soundId]: DEFAULT_NOTIFICATION_SOUND_ID,
  [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: DEFAULT_NOTIFICATION_SOUND_ID,
};

/** Non-empty partial write. Keys are the stored preference keys. Unknown fields fail `.strict()`. */
export const updatePreferencesSchema = z
  .object({
    [APPEARANCE_PREFERENCE_KEYS.theme]: appearanceThemeSchema.optional(),
    [APPEARANCE_PREFERENCE_KEYS.locale]: appearanceLocaleSchema.optional(),
    [NOTIFICATION_PREFERENCE_KEYS.soundMode]: notificationSoundModeSchema.optional(),
    [NOTIFICATION_PREFERENCE_KEYS.soundId]: notificationSoundIdSchema.optional(),
    [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: notificationSoundIdSchema.optional(),
    [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: stableVersionSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one preference is required.",
  });

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
