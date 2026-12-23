import { z } from "zod";
import { type PasswordComplexity } from "../auth/password-policy.schema";
export declare const settingLogLevelSchema: z.ZodEnum<{
    error: "error";
    fatal: "fatal";
    warn: "warn";
    info: "info";
    debug: "debug";
    trace: "trace";
}>;
export type SettingLogLevel = z.infer<typeof settingLogLevelSchema>;
export declare const registrationModeSchema: z.ZodEnum<{
    closed: "closed";
    open: "open";
    invitation: "invitation";
}>;
export type RegistrationMode = z.infer<typeof registrationModeSchema>;
export declare const projectCreationModeSchema: z.ZodEnum<{
    everyone: "everyone";
    admins: "admins";
}>;
export type ProjectCreationMode = z.infer<typeof projectCreationModeSchema>;
export declare const MAX_ALLOWED_EMAIL_DOMAINS = 100;
export declare const allowedEmailDomainSchema: z.ZodString;
export declare const secretStateSchema: z.ZodObject<{
    state: z.ZodEnum<{
        set: "set";
        unset: "unset";
        unreadable: "unreadable";
    }>;
}, z.core.$strict>;
export type SecretState = z.infer<typeof secretStateSchema>;
/**
 * One settings group. `fields` holds the non-secret fields with no defaults and no refinements,
 * so partial and extended variants can be derived from it. Cross-field rules live in `refine`
 * and run against the merged group.
 */
interface GroupDefinition<F extends z.ZodObject, S extends string> {
    fields: F;
    defaults: z.infer<F>;
    secrets: readonly S[];
    refine?: (value: z.infer<F>, ctx: z.RefinementCtx) => void;
}
export declare const SYSTEM_SETTINGS: {
    readonly general: GroupDefinition<z.ZodObject<{
        appName: z.ZodString;
    }, z.core.$strict>, never>;
    readonly security: GroupDefinition<z.ZodObject<{
        sessionTtlDays: z.ZodNumber;
        sessionIdleHours: z.ZodNumber;
        emailVerificationRequired: z.ZodBoolean;
        passwordMinLength: z.ZodNumber;
        passwordRequireUppercase: z.ZodBoolean;
        passwordRequireLowercase: z.ZodBoolean;
        passwordRequireDigit: z.ZodBoolean;
        passwordRequireSymbol: z.ZodBoolean;
        passwordHistoryCount: z.ZodNumber;
        passwordExpiryDays: z.ZodNullable<z.ZodNumber>;
        maxFailedLogins: z.ZodNumber;
        lockoutMinutes: z.ZodNumber;
        maxFailedLoginsPerIp: z.ZodNumber;
        maxRegistrationsPerIp: z.ZodNumber;
        maxFailedPasswordChanges: z.ZodNumber;
    }, z.core.$strict>, never>;
    readonly mail: GroupDefinition<z.ZodObject<{
        enabled: z.ZodBoolean;
        host: z.ZodNullable<z.ZodString>;
        port: z.ZodNumber;
        secure: z.ZodBoolean;
        user: z.ZodString;
        from: z.ZodString;
    }, z.core.$strict>, "password">;
    readonly notifications: GroupDefinition<z.ZodObject<{
        emailEnabled: z.ZodBoolean;
    }, z.core.$strict>, never>;
    readonly plugins: GroupDefinition<z.ZodObject<{
        registryRepo: z.ZodString;
        registryCacheTtlSeconds: z.ZodNumber;
    }, z.core.$strict>, "registryToken">;
    readonly updates: GroupDefinition<z.ZodObject<{
        checkEnabled: z.ZodBoolean;
    }, z.core.$strict>, never>;
    readonly calls: GroupDefinition<z.ZodObject<{
        enabled: z.ZodBoolean;
    }, z.core.$strict>, never>;
    readonly diagnostics: GroupDefinition<z.ZodObject<{
        logLevel: z.ZodNullable<z.ZodEnum<{
            error: "error";
            fatal: "fatal";
            warn: "warn";
            info: "info";
            debug: "debug";
            trace: "trace";
        }>>;
    }, z.core.$strict>, never>;
    readonly files: GroupDefinition<z.ZodObject<{
        maxByteSize: z.ZodNumber;
        allowedExtensions: z.ZodNullable<z.ZodArray<z.ZodString>>;
        maxAttachments: z.ZodNullable<z.ZodNumber>;
    }, z.core.$strict>, never>;
    readonly access: GroupDefinition<z.ZodObject<{
        registration: z.ZodEnum<{
            closed: "closed";
            open: "open";
            invitation: "invitation";
        }>;
        allowedEmailDomains: z.ZodNullable<z.ZodArray<z.ZodString>>;
        projectCreation: z.ZodEnum<{
            everyone: "everyone";
            admins: "admins";
        }>;
        maxJoinLinkDuration: z.ZodEnum<{
            unlimited: "unlimited";
            "30d": "30d";
            "7d": "7d";
            "1d": "1d";
            "1h": "1h";
        }>;
    }, z.core.$strict>, never>;
};
type Registry = typeof SYSTEM_SETTINGS;
export type SystemSettingGroup = keyof Registry;
export declare const SYSTEM_SETTING_GROUPS: SystemSettingGroup[];
export declare const systemSettingGroupSchema: z.ZodEnum<{
    calls: "calls";
    files: "files";
    general: "general";
    security: "security";
    mail: "mail";
    notifications: "notifications";
    plugins: "plugins";
    updates: "updates";
    diagnostics: "diagnostics";
    access: "access";
}>;
type FieldsOf<G extends SystemSettingGroup> = z.infer<Registry[G]["fields"]>;
export type SystemSettingSecretField<G extends SystemSettingGroup> = Registry[G]["secrets"][number];
/** Non-secret values of a group. */
export type SystemSettingValues<G extends SystemSettingGroup> = FieldsOf<G>;
/** Group as the API returns it: secrets redacted to their state. */
export type ResolvedSystemSettings<G extends SystemSettingGroup> = FieldsOf<G> & Record<SystemSettingSecretField<G>, SecretState>;
/** Patch body: any non-empty subset; a secret takes a new value or `null` to clear it. */
export type SystemSettingPatch<G extends SystemSettingGroup> = Partial<FieldsOf<G>> & Partial<Record<SystemSettingSecretField<G>, string | null>>;
/** Validates the full merged group (non-secret fields), including cross-field rules. */
export declare function systemSettingValuesSchema<G extends SystemSettingGroup>(group: G): z.ZodType<FieldsOf<G>>;
export declare function systemSettingPatchSchema<G extends SystemSettingGroup>(group: G): z.ZodType<SystemSettingPatch<G>>;
export declare const notificationBackendSchema: z.ZodEnum<{
    redis: "redis";
    "in-process": "in-process";
}>;
export type NotificationBackend = z.infer<typeof notificationBackendSchema>;
export declare const systemSettingsRuntimeSchema: z.ZodObject<{
    version: z.ZodString;
    nodeEnv: z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>;
    storageDriver: z.ZodEnum<{
        fs: "fs";
        s3: "s3";
    }>;
    notificationBackend: z.ZodEnum<{
        redis: "redis";
        "in-process": "in-process";
    }>;
    realtimeRedisEnabled: z.ZodBoolean;
    callsConfigured: z.ZodBoolean;
}, z.core.$strict>;
export type SystemSettingsRuntime = z.infer<typeof systemSettingsRuntimeSchema>;
export declare const systemSettingsSchema: z.ZodObject<{
    general: z.ZodType<ResolvedSystemSettings<"general">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"general">, unknown>>;
    security: z.ZodType<ResolvedSystemSettings<"security">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"security">, unknown>>;
    mail: z.ZodType<ResolvedSystemSettings<"mail">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"mail">, unknown>>;
    notifications: z.ZodType<ResolvedSystemSettings<"notifications">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"notifications">, unknown>>;
    plugins: z.ZodType<ResolvedSystemSettings<"plugins">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"plugins">, unknown>>;
    updates: z.ZodType<ResolvedSystemSettings<"updates">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"updates">, unknown>>;
    calls: z.ZodType<ResolvedSystemSettings<"calls">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"calls">, unknown>>;
    diagnostics: z.ZodType<ResolvedSystemSettings<"diagnostics">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"diagnostics">, unknown>>;
    files: z.ZodType<ResolvedSystemSettings<"files">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"files">, unknown>>;
    access: z.ZodType<ResolvedSystemSettings<"access">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"access">, unknown>>;
}, z.core.$strict>;
export type SystemSettings = {
    [G in SystemSettingGroup]: ResolvedSystemSettings<G>;
};
/** `GET /system/settings`. */
export declare const systemSettingsResponseSchema: z.ZodObject<{
    settings: z.ZodObject<{
        general: z.ZodType<ResolvedSystemSettings<"general">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"general">, unknown>>;
        security: z.ZodType<ResolvedSystemSettings<"security">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"security">, unknown>>;
        mail: z.ZodType<ResolvedSystemSettings<"mail">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"mail">, unknown>>;
        notifications: z.ZodType<ResolvedSystemSettings<"notifications">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"notifications">, unknown>>;
        plugins: z.ZodType<ResolvedSystemSettings<"plugins">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"plugins">, unknown>>;
        updates: z.ZodType<ResolvedSystemSettings<"updates">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"updates">, unknown>>;
        calls: z.ZodType<ResolvedSystemSettings<"calls">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"calls">, unknown>>;
        diagnostics: z.ZodType<ResolvedSystemSettings<"diagnostics">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"diagnostics">, unknown>>;
        files: z.ZodType<ResolvedSystemSettings<"files">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"files">, unknown>>;
        access: z.ZodType<ResolvedSystemSettings<"access">, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<"access">, unknown>>;
    }, z.core.$strict>;
    runtime: z.ZodObject<{
        version: z.ZodString;
        nodeEnv: z.ZodEnum<{
            development: "development";
            test: "test";
            production: "production";
        }>;
        storageDriver: z.ZodEnum<{
            fs: "fs";
            s3: "s3";
        }>;
        notificationBackend: z.ZodEnum<{
            redis: "redis";
            "in-process": "in-process";
        }>;
        realtimeRedisEnabled: z.ZodBoolean;
        callsConfigured: z.ZodBoolean;
    }, z.core.$strict>;
}, z.core.$strict>;
export type SystemSettingsResponse = z.infer<typeof systemSettingsResponseSchema>;
export declare function systemSettingGroupResponseSchema<G extends SystemSettingGroup>(group: G): z.ZodType<ResolvedSystemSettings<G>, unknown, z.core.$ZodTypeInternals<ResolvedSystemSettings<G>, unknown>>;
export declare function systemSettingDefaults<G extends SystemSettingGroup>(group: G): FieldsOf<G>;
export declare function systemSettingSecretFields<G extends SystemSettingGroup>(group: G): readonly SystemSettingSecretField<G>[];
/** The password rules under the names `evaluatePasswordPolicy` and the public settings use. */
export declare function securityPasswordComplexity(security: SystemSettingValues<"security">): PasswordComplexity;
export {};
