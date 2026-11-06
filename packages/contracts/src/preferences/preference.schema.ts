import { z } from "zod";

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

/** Leaf keys stored in `user_preferences`. Theme, locale, and availability stay off this set. */
export const NOTIFICATION_PREFERENCE_KEYS = {
  soundMode: "notifications.soundMode",
  soundId: "notifications.soundId",
  mentionSoundId: "notifications.mentionSoundId",
} as const;

export const notificationPreferenceKeySchema = z.enum([
  NOTIFICATION_PREFERENCE_KEYS.soundMode,
  NOTIFICATION_PREFERENCE_KEYS.soundId,
  NOTIFICATION_PREFERENCE_KEYS.mentionSoundId,
]);

export type NotificationPreferenceKey = z.infer<typeof notificationPreferenceKeySchema>;

/** Resolved bag on the self public user. Raw EAV rows never leave the API. */
export const notificationPreferencesSchema = z
  .object({
    notificationSound: notificationSoundModeSchema,
    notificationSoundId: notificationSoundIdSchema,
    mentionSoundId: notificationSoundIdSchema,
  })
  .strict();

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

export const defaultNotificationPreferences: NotificationPreferences = {
  notificationSound: "ALL",
  notificationSoundId: DEFAULT_NOTIFICATION_SOUND_ID,
  mentionSoundId: DEFAULT_NOTIFICATION_SOUND_ID,
};

/** Non-empty partial write. Unknown fields fail `.strict()`. */
export const updatePreferencesSchema = z
  .object({
    notificationSound: notificationSoundModeSchema.optional(),
    notificationSoundId: notificationSoundIdSchema.optional(),
    mentionSoundId: notificationSoundIdSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.notificationSound !== undefined ||
      value.notificationSoundId !== undefined ||
      value.mentionSoundId !== undefined,
    { message: "At least one preference is required." },
  );

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
