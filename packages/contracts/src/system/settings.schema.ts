import { z } from "zod";

import {
  PASSWORD_HISTORY_MAX,
  type PasswordComplexity,
  passwordComplexitySchema,
} from "../auth/password-policy.schema";
import { UPLOAD_DEFAULT_MAX_BYTE_SIZE, uploadLimitsSchema } from "../files/upload.schema";
import { joinTokenDurationSchema } from "../projects/join-token.schema";

const REGISTRY_REPO_PATTERN = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

/** Plaintext secrets are only ever written, never read back. */
const secretInputSchema = z.string().min(1).max(4096);

export const settingLogLevelSchema = z.enum(["fatal", "error", "warn", "info", "debug", "trace"]);

export type SettingLogLevel = z.infer<typeof settingLogLevelSchema>;

export const registrationModeSchema = z.enum(["open", "invitation", "closed"]);

export type RegistrationMode = z.infer<typeof registrationModeSchema>;

export const projectCreationModeSchema = z.enum(["everyone", "admins"]);

export type ProjectCreationMode = z.infer<typeof projectCreationModeSchema>;

export const MAX_ALLOWED_EMAIL_DOMAINS = 100;

export const allowedEmailDomainSchema = z
  .string()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/);

export const secretStateSchema = z
  .object({ state: z.enum(["unset", "set", "unreadable"]) })
  .strict();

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

/** A registry entry seen through its common shape, for the derivation helpers below. */
function definitionOf(group: SystemSettingGroup): GroupDefinition<z.ZodObject, string> {
  return SYSTEM_SETTINGS[group];
}

function defineGroup<F extends z.ZodObject, const S extends string = never>(
  definition: GroupDefinition<F, S>,
): GroupDefinition<F, S> {
  return definition;
}

export const SYSTEM_SETTINGS = {
  general: defineGroup({
    fields: z.object({ appName: z.string().trim().min(1).max(60) }).strict(),
    defaults: { appName: "abinest" },
    secrets: [],
  }),
  security: defineGroup({
    fields: z
      .object({
        sessionTtlDays: z.number().int().min(1).max(365),
        sessionIdleHours: z.number().int().min(1).max(720),
        emailVerificationRequired: z.boolean(),
        passwordMinLength: passwordComplexitySchema.shape.minLength,
        passwordRequireUppercase: passwordComplexitySchema.shape.requireUppercase,
        passwordRequireLowercase: passwordComplexitySchema.shape.requireLowercase,
        passwordRequireDigit: passwordComplexitySchema.shape.requireDigit,
        passwordRequireSymbol: passwordComplexitySchema.shape.requireSymbol,
        /** 0 turns the history check off. */
        passwordHistoryCount: z.number().int().min(0).max(PASSWORD_HISTORY_MAX),
        /** `null` turns expiry off. */
        passwordExpiryDays: z.number().int().min(1).max(3650).nullable(),
        /** The per-account and lockout ranges follow OWASP WSTG-ATHN-03. */
        maxFailedLogins: z.number().int().min(3).max(10),
        lockoutMinutes: z.number().int().min(5).max(30),
        maxFailedLoginsPerIp: z.number().int().min(20).max(1000),
        maxRegistrationsPerIp: z.number().int().min(1).max(1000),
        maxFailedPasswordChanges: z.number().int().min(3).max(10),
      })
      .strict(),
    defaults: {
      sessionTtlDays: 7,
      sessionIdleHours: 12,
      emailVerificationRequired: false,
      passwordMinLength: 8,
      passwordRequireUppercase: false,
      passwordRequireLowercase: false,
      passwordRequireDigit: false,
      passwordRequireSymbol: false,
      passwordHistoryCount: 5,
      passwordExpiryDays: 90,
      maxFailedLogins: 5,
      lockoutMinutes: 15,
      maxFailedLoginsPerIp: 50,
      maxRegistrationsPerIp: 5,
      maxFailedPasswordChanges: 5,
    },
    secrets: [],
    refine: (value, ctx) => {
      if (value.sessionIdleHours > value.sessionTtlDays * 24) {
        ctx.addIssue({
          code: "custom",
          path: ["sessionIdleHours"],
          message: "sessionIdleHours must not exceed sessionTtlDays * 24",
        });
      }
    },
  }),
  mail: defineGroup({
    fields: z
      .object({
        enabled: z.boolean(),
        host: z.string().trim().min(1).max(255).nullable(),
        port: z.number().int().min(1).max(65535),
        secure: z.boolean(),
        user: z.string().max(255),
        from: z.string().trim().min(1).max(320),
      })
      .strict(),
    defaults: {
      enabled: false,
      host: null,
      port: 587,
      secure: false,
      user: "",
      from: "abinest <noreply@localhost>",
    },
    secrets: ["password"],
    refine: (value, ctx) => {
      if (value.enabled && !value.host) {
        ctx.addIssue({
          code: "custom",
          path: ["host"],
          message: "host is required when mail is enabled",
        });
      }
    },
  }),
  notifications: defineGroup({
    fields: z.object({ emailEnabled: z.boolean() }).strict(),
    defaults: { emailEnabled: false },
    secrets: [],
  }),
  plugins: defineGroup({
    fields: z
      .object({
        registryRepo: z.string().regex(REGISTRY_REPO_PATTERN, "must be <owner>/<name>"),
        registryCacheTtlSeconds: z.number().int().min(0),
      })
      .strict(),
    defaults: { registryRepo: "abinest/plugin-registry", registryCacheTtlSeconds: 300 },
    secrets: ["registryToken"],
  }),
  updates: defineGroup({
    fields: z.object({ checkEnabled: z.boolean() }).strict(),
    defaults: { checkEnabled: true },
    secrets: [],
  }),
  calls: defineGroup({
    fields: z.object({ enabled: z.boolean() }).strict(),
    defaults: { enabled: true },
    secrets: [],
  }),
  diagnostics: defineGroup({
    fields: z.object({ logLevel: settingLogLevelSchema.nullable() }).strict(),
    defaults: { logLevel: null },
    secrets: [],
  }),
  files: defineGroup({
    fields: uploadLimitsSchema,
    defaults: {
      maxByteSize: UPLOAD_DEFAULT_MAX_BYTE_SIZE,
      allowedExtensions: null,
      maxAttachments: null,
    },
    secrets: [],
  }),
  access: defineGroup({
    fields: z
      .object({
        registration: registrationModeSchema,
        /** `null` allows every domain. */
        allowedEmailDomains: z
          .array(allowedEmailDomainSchema)
          .min(1)
          .max(MAX_ALLOWED_EMAIL_DOMAINS)
          .refine((entries) => new Set(entries).size === entries.length, {
            message: "domains must be unique",
          })
          .nullable(),
        projectCreation: projectCreationModeSchema,
        maxJoinLinkDuration: joinTokenDurationSchema,
      })
      .strict(),
    defaults: {
      registration: "open",
      allowedEmailDomains: null,
      projectCreation: "everyone",
      maxJoinLinkDuration: "unlimited",
    },
    secrets: [],
  }),
} as const;

type Registry = typeof SYSTEM_SETTINGS;

export type SystemSettingGroup = keyof Registry;

// Safe: the keys of an `as const` literal are exactly SystemSettingGroup.
export const SYSTEM_SETTING_GROUPS = Object.keys(SYSTEM_SETTINGS) as SystemSettingGroup[];

// Safe: the registry is a non-empty literal.
export const systemSettingGroupSchema = z.enum(
  SYSTEM_SETTING_GROUPS as [SystemSettingGroup, ...SystemSettingGroup[]],
);

type FieldsOf<G extends SystemSettingGroup> = z.infer<Registry[G]["fields"]>;

export type SystemSettingSecretField<G extends SystemSettingGroup> = Registry[G]["secrets"][number];

/** Non-secret values of a group. */
export type SystemSettingValues<G extends SystemSettingGroup> = FieldsOf<G>;

/** Group as the API returns it: secrets redacted to their state. */
export type ResolvedSystemSettings<G extends SystemSettingGroup> = FieldsOf<G> &
  Record<SystemSettingSecretField<G>, SecretState>;

/** Patch body: any non-empty subset; a secret takes a new value or `null` to clear it. */
export type SystemSettingPatch<G extends SystemSettingGroup> = Partial<FieldsOf<G>> &
  Partial<Record<SystemSettingSecretField<G>, string | null>>;

function secretShape(secrets: readonly string[], schema: z.ZodType): Record<string, z.ZodType> {
  return Object.fromEntries(secrets.map((name) => [name, schema]));
}

/** Validates the full merged group (non-secret fields), including cross-field rules. */
export function systemSettingValuesSchema<G extends SystemSettingGroup>(
  group: G,
): z.ZodType<FieldsOf<G>> {
  const definition = definitionOf(group);
  const refine = definition.refine;
  const schema = refine
    ? definition.fields.superRefine((value, ctx) => refine(value, ctx))
    : definition.fields;
  // Safe: `definitionOf` only widened the type; this is the schema of group G.
  return schema as unknown as z.ZodType<FieldsOf<G>>;
}

export function systemSettingPatchSchema<G extends SystemSettingGroup>(
  group: G,
): z.ZodType<SystemSettingPatch<G>> {
  const definition = definitionOf(group);
  // Safe: built from group G's own fields and secrets, which is what SystemSettingPatch<G> describes.
  return definition.fields
    .partial()
    .extend(secretShape(definition.secrets, secretInputSchema.nullable().optional()))
    .strict()
    .refine((value) => Object.keys(value).length > 0, {
      message: "at least one field is required",
    }) as unknown as z.ZodType<SystemSettingPatch<G>>;
}

function resolvedGroupSchema<G extends SystemSettingGroup>(group: G) {
  const definition = definitionOf(group);
  // Safe: group G's fields plus its secrets as SecretState, i.e. ResolvedSystemSettings<G>.
  return definition.fields
    .extend(secretShape(definition.secrets, secretStateSchema))
    .strict() as unknown as z.ZodType<ResolvedSystemSettings<G>>;
}

export const notificationBackendSchema = z.enum(["redis", "in-process"]);

export type NotificationBackend = z.infer<typeof notificationBackendSchema>;

export const systemSettingsRuntimeSchema = z
  .object({
    version: z.string().min(1),
    nodeEnv: z.enum(["development", "test", "production"]),
    storageDriver: z.enum(["fs", "s3"]),
    notificationBackend: notificationBackendSchema,
    realtimeRedisEnabled: z.boolean(),
    callsConfigured: z.boolean(),
  })
  .strict();

export type SystemSettingsRuntime = z.infer<typeof systemSettingsRuntimeSchema>;

export const systemSettingsSchema = z
  .object({
    general: resolvedGroupSchema("general"),
    security: resolvedGroupSchema("security"),
    mail: resolvedGroupSchema("mail"),
    notifications: resolvedGroupSchema("notifications"),
    plugins: resolvedGroupSchema("plugins"),
    updates: resolvedGroupSchema("updates"),
    calls: resolvedGroupSchema("calls"),
    diagnostics: resolvedGroupSchema("diagnostics"),
    files: resolvedGroupSchema("files"),
    access: resolvedGroupSchema("access"),
  })
  .strict();

export type SystemSettings = { [G in SystemSettingGroup]: ResolvedSystemSettings<G> };

/** `GET /system/settings`. */
export const systemSettingsResponseSchema = z
  .object({
    settings: systemSettingsSchema,
    runtime: systemSettingsRuntimeSchema,
  })
  .strict();

export type SystemSettingsResponse = z.infer<typeof systemSettingsResponseSchema>;

export function systemSettingGroupResponseSchema<G extends SystemSettingGroup>(group: G) {
  return resolvedGroupSchema(group);
}

export function systemSettingDefaults<G extends SystemSettingGroup>(group: G): FieldsOf<G> {
  return structuredClone(SYSTEM_SETTINGS[group].defaults) as FieldsOf<G>;
}

export function systemSettingSecretFields<G extends SystemSettingGroup>(
  group: G,
): readonly SystemSettingSecretField<G>[] {
  return SYSTEM_SETTINGS[group].secrets;
}

/** The password rules under the names `evaluatePasswordPolicy` and the public settings use. */
export function securityPasswordComplexity(
  security: SystemSettingValues<"security">,
): PasswordComplexity {
  return {
    minLength: security.passwordMinLength,
    requireUppercase: security.passwordRequireUppercase,
    requireLowercase: security.passwordRequireLowercase,
    requireDigit: security.passwordRequireDigit,
    requireSymbol: security.passwordRequireSymbol,
  };
}
