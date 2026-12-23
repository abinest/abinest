import { z } from "zod";
/** Closed catalog served from `apps/panel/public/sounds/<id>.mp3`. */
export declare const NOTIFICATION_SOUND_IDS: readonly ["bounce", "buton", "cash", "connect", "glass", "pop"];
export declare const notificationSoundIdSchema: z.ZodEnum<{
    pop: "pop";
    bounce: "bounce";
    buton: "buton";
    cash: "cash";
    connect: "connect";
    glass: "glass";
}>;
export type NotificationSoundId = z.infer<typeof notificationSoundIdSchema>;
export declare const DEFAULT_NOTIFICATION_SOUND_ID: NotificationSoundId;
export declare const notificationSoundCatalog: {
    id: "pop" | "bounce" | "buton" | "cash" | "connect" | "glass";
    file: "/sounds/pop.mp3" | "/sounds/bounce.mp3" | "/sounds/buton.mp3" | "/sounds/cash.mp3" | "/sounds/connect.mp3" | "/sounds/glass.mp3";
}[];
export type NotificationSoundCatalogEntry = (typeof notificationSoundCatalog)[number];
export declare const notificationSoundModeSchema: z.ZodEnum<{
    ALL: "ALL";
    MENTIONS: "MENTIONS";
    SILENT: "SILENT";
}>;
export type NotificationSoundMode = z.infer<typeof notificationSoundModeSchema>;
/** Leaf keys stored in `user_preferences`. Availability stays on the user row. */
export declare const NOTIFICATION_PREFERENCE_KEYS: {
    readonly soundMode: "notifications.soundMode";
    readonly soundId: "notifications.soundId";
    readonly mentionSoundId: "notifications.mentionSoundId";
};
export declare const appearanceThemeSchema: z.ZodEnum<{
    light: "light";
    dark: "dark";
}>;
export type AppearanceTheme = z.infer<typeof appearanceThemeSchema>;
export declare const appearanceLocaleSchema: z.ZodEnum<{
    en: "en";
    tr: "tr";
}>;
export type AppearanceLocale = z.infer<typeof appearanceLocaleSchema>;
/** Account appearance. Missing rows stay null so the client keeps its local choice. */
export declare const APPEARANCE_PREFERENCE_KEYS: {
    readonly theme: "appearance.theme";
    readonly locale: "appearance.locale";
};
/**
 * Admin-only keys. The service returns and accepts them for ADMIN callers only, and the
 * Preferences page never renders them.
 */
export declare const SYSTEM_PREFERENCE_KEYS: {
    readonly dismissedUpdateVersion: "system.dismissedUpdateVersion";
};
export declare const SYSTEM_PREFERENCE_KEY_LIST: readonly ["system.dismissedUpdateVersion"];
export declare function isSystemPreferenceKey(key: string): boolean;
/** User-editable keys. System keys are deliberately excluded. */
export declare const PREFERENCE_KEYS: readonly ["appearance.theme", "appearance.locale", "notifications.soundMode", "notifications.soundId", "notifications.mentionSoundId"];
export declare const notificationPreferenceKeySchema: z.ZodEnum<{
    "notifications.soundMode": "notifications.soundMode";
    "notifications.soundId": "notifications.soundId";
    "notifications.mentionSoundId": "notifications.mentionSoundId";
}>;
export type NotificationPreferenceKey = z.infer<typeof notificationPreferenceKeySchema>;
/**
 * Caller preferences keyed by the stored preference key.
 * Notification keys are filled with defaults. Appearance keys stay null until saved.
 * System keys are present only for admins.
 * This document is not part of `GET /auth/me`.
 */
export declare const userPreferencesSchema: z.ZodObject<{
    "appearance.theme": z.ZodNullable<z.ZodEnum<{
        light: "light";
        dark: "dark";
    }>>;
    "appearance.locale": z.ZodNullable<z.ZodEnum<{
        en: "en";
        tr: "tr";
    }>>;
    "notifications.soundMode": z.ZodEnum<{
        ALL: "ALL";
        MENTIONS: "MENTIONS";
        SILENT: "SILENT";
    }>;
    "notifications.soundId": z.ZodEnum<{
        pop: "pop";
        bounce: "bounce";
        buton: "buton";
        cash: "cash";
        connect: "connect";
        glass: "glass";
    }>;
    "notifications.mentionSoundId": z.ZodEnum<{
        pop: "pop";
        bounce: "bounce";
        buton: "buton";
        cash: "cash";
        connect: "connect";
        glass: "glass";
    }>;
    "system.dismissedUpdateVersion": z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strict>;
export type UserPreferences = z.infer<typeof userPreferencesSchema>;
export declare const defaultUserPreferences: UserPreferences;
/** Non-empty partial write. Keys are the stored preference keys. Unknown fields fail `.strict()`. */
export declare const updatePreferencesSchema: z.ZodObject<{
    "appearance.theme": z.ZodOptional<z.ZodEnum<{
        light: "light";
        dark: "dark";
    }>>;
    "appearance.locale": z.ZodOptional<z.ZodEnum<{
        en: "en";
        tr: "tr";
    }>>;
    "notifications.soundMode": z.ZodOptional<z.ZodEnum<{
        ALL: "ALL";
        MENTIONS: "MENTIONS";
        SILENT: "SILENT";
    }>>;
    "notifications.soundId": z.ZodOptional<z.ZodEnum<{
        pop: "pop";
        bounce: "bounce";
        buton: "buton";
        cash: "cash";
        connect: "connect";
        glass: "glass";
    }>>;
    "notifications.mentionSoundId": z.ZodOptional<z.ZodEnum<{
        pop: "pop";
        bounce: "bounce";
        buton: "buton";
        cash: "cash";
        connect: "connect";
        glass: "glass";
    }>>;
    "system.dismissedUpdateVersion": z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
