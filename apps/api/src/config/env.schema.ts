import { z } from "zod";

/** Parses a `"true"`/`"false"` env string into a boolean with the given default. */
function boolFromEnv(defaultValue: "true" | "false") {
  return z
    .enum(["true", "false"])
    .default(defaultValue)
    .transform((value) => value === "true");
}

/** Treats missing or empty env strings as `undefined` so optional fields stay optional. */
function emptyToUndefined(value: unknown): unknown {
  return value === "" || value === undefined ? undefined : value;
}

/**
 * Runtime environment schema. Parsed once at boot; the app fails fast on any
 * invalid/missing variable so misconfiguration never reaches request handling.
 *
 * Storage / mail / notification are opt-in (`*_ENABLED`, default false). Feature-specific
 * vars are only required when the matching flag is true.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),

    // Logging — defaults per-env below when unset (verbose in dev, lean in prod).
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),

    // Database
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

    // Auth — HMAC secret for signed CSRF cookies (also historically named for JWT).
    JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
    // Encrypts secret system settings at rest. Unset: secret settings cannot be stored.
    SETTINGS_ENCRYPTION_KEY: z.preprocess(
      emptyToUndefined,
      z.string().min(32, "SETTINGS_ENCRYPTION_KEY must be at least 32 characters").optional(),
    ),
    SESSION_TTL_DAYS: z.coerce.number().int().positive().default(7),
    SESSION_IDLE_HOURS: z.coerce.number().int().positive().default(12),
    // Bootstrap admin. Optional when users already exist; the seed step requires both on an empty table.
    ADMIN_EMAIL: z.preprocess(emptyToUndefined, z.email().optional()),
    ADMIN_PASSWORD: z.preprocess(emptyToUndefined, z.string().min(8).max(128).optional()),

    // CORS — comma-separated list of allowed origins. Required (non-empty) in production.
    CORS_ORIGINS: z
      .string()
      .default("")
      .transform((value) =>
        value
          .split(",")
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    // Storage — S3-compatible (MinIO / RustFS / AWS S3). Required when STORAGE_ENABLED.
    STORAGE_ENABLED: boolFromEnv("false"),
    STORAGE_ENDPOINT: z.preprocess(emptyToUndefined, z.string().url().optional()),
    STORAGE_REGION: z.string().min(1).default("us-east-1"),
    STORAGE_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    STORAGE_SECRET_ACCESS_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    STORAGE_BUCKET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    // Path-style addressing is required by MinIO/RustFS; disable only for AWS S3.
    STORAGE_FORCE_PATH_STYLE: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    // Optional public/CDN base URL for building direct object links.
    STORAGE_PUBLIC_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
    // Default lifetime for generated presigned upload/download URLs.
    STORAGE_PRESIGN_EXPIRES_SECONDS: z.coerce.number().int().positive().default(900),

    // Redis — BullMQ (notifications) and optional Socket.IO adapter.
    REDIS_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    REALTIME_REDIS_ENABLED: boolFromEnv("false"),

    // Mail — SMTP transport. Required when MAIL_ENABLED.
    MAIL_ENABLED: boolFromEnv("false"),
    MAIL_HOST: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    MAIL_PORT: z.coerce.number().int().positive().default(1025),
    MAIL_SECURE: boolFromEnv("false"),
    // Optional; leave empty for unauthenticated local relays (Mailpit).
    MAIL_USER: z.string().default(""),
    MAIL_PASSWORD: z.string().default(""),
    // Sender address, optionally "Display Name <email@example.com>".
    MAIL_FROM: z.string().min(1).default("abinest <noreply@localhost>"),
    MAIL_APP_NAME: z.string().min(1).default("abinest"),

    // Notifications — queue + channel flags. The module always loads.
    // Redis and the worker are wired only when NOTIFICATION_ENABLED.
    NOTIFICATION_ENABLED: boolFromEnv("false"),
    NOTIFICATION_QUEUE_NAME: z.string().min(1).default("notifications"),
    NOTIFICATION_EMAIL_ENABLED: boolFromEnv("false"),
    NOTIFICATION_SMS_ENABLED: boolFromEnv("false"),

    // Plugins directory. The default is resolved from the package root in AppConfigService.
    PLUGINS_DIR: z.preprocess(emptyToUndefined, z.string().min(1).optional()),

    // Plugin registry: `<owner>/<name>` of the repository holding index.json.
    PLUGIN_REGISTRY_REPO: z
      .string()
      .regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/, "must be <owner>/<name>")
      .default("abinest/plugin-registry"),
    // Unset for public repositories; only ever sent to api.github.com.
    PLUGIN_REGISTRY_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    PLUGIN_REGISTRY_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(300),

    // Admin update check against GitHub Releases of abinest/abinest. Never runs in development.
    UPDATE_CHECK_ENABLED: boolFromEnv("true"),

    // Dev hot reload of plugins. Unset: on in development, off in production and test.
    PLUGINS_WATCH: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),

    // Plugin worker limits. Timers run on the host; only the heap limit is applied to the worker.
    PLUGIN_START_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
    PLUGIN_STOP_TIMEOUT_MS: z.coerce.number().int().positive().default(5_000),
    PLUGIN_INVOKE_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
    PLUGIN_PING_INTERVAL_MS: z.coerce.number().int().positive().default(5_000),
    PLUGIN_PING_MAX_MISSES: z.coerce.number().int().positive().default(3),
    PLUGIN_WORKER_MAX_OLD_GEN_MB: z.coerce.number().int().positive().default(256),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && env.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "CORS_ORIGINS must list at least one origin when NODE_ENV=production",
      });
    }

    if (env.ADMIN_EMAIL && !env.ADMIN_PASSWORD) {
      ctx.addIssue({
        code: "custom",
        path: ["ADMIN_PASSWORD"],
        message: "ADMIN_PASSWORD is required when ADMIN_EMAIL is set",
      });
    }

    if (env.ADMIN_PASSWORD && !env.ADMIN_EMAIL) {
      ctx.addIssue({
        code: "custom",
        path: ["ADMIN_EMAIL"],
        message: "ADMIN_EMAIL is required when ADMIN_PASSWORD is set",
      });
    }

    if (env.STORAGE_ENABLED) {
      if (!env.STORAGE_ENDPOINT) {
        ctx.addIssue({
          code: "custom",
          path: ["STORAGE_ENDPOINT"],
          message: "STORAGE_ENDPOINT is required when STORAGE_ENABLED=true",
        });
      }
      if (!env.STORAGE_ACCESS_KEY_ID) {
        ctx.addIssue({
          code: "custom",
          path: ["STORAGE_ACCESS_KEY_ID"],
          message: "STORAGE_ACCESS_KEY_ID is required when STORAGE_ENABLED=true",
        });
      }
      if (!env.STORAGE_SECRET_ACCESS_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["STORAGE_SECRET_ACCESS_KEY"],
          message: "STORAGE_SECRET_ACCESS_KEY is required when STORAGE_ENABLED=true",
        });
      }
      if (!env.STORAGE_BUCKET) {
        ctx.addIssue({
          code: "custom",
          path: ["STORAGE_BUCKET"],
          message: "STORAGE_BUCKET is required when STORAGE_ENABLED=true",
        });
      }
    }

    if (env.MAIL_ENABLED && !env.MAIL_HOST) {
      ctx.addIssue({
        code: "custom",
        path: ["MAIL_HOST"],
        message: "MAIL_HOST is required when MAIL_ENABLED=true",
      });
    }

    if (env.NOTIFICATION_ENABLED && !env.REDIS_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message: "REDIS_URL is required when NOTIFICATION_ENABLED=true",
      });
    }

    if (env.REALTIME_REDIS_ENABLED && !env.REDIS_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message: "REDIS_URL is required when REALTIME_REDIS_ENABLED=true",
      });
    }

    if (env.NOTIFICATION_EMAIL_ENABLED && !env.NOTIFICATION_ENABLED) {
      ctx.addIssue({
        code: "custom",
        path: ["NOTIFICATION_EMAIL_ENABLED"],
        message: "NOTIFICATION_EMAIL_ENABLED requires NOTIFICATION_ENABLED=true",
      });
    }

    if (env.NOTIFICATION_EMAIL_ENABLED && !env.MAIL_ENABLED) {
      ctx.addIssue({
        code: "custom",
        path: ["NOTIFICATION_EMAIL_ENABLED"],
        message: "NOTIFICATION_EMAIL_ENABLED requires MAIL_ENABLED=true",
      });
    }

    if (env.NOTIFICATION_SMS_ENABLED && !env.NOTIFICATION_ENABLED) {
      ctx.addIssue({
        code: "custom",
        path: ["NOTIFICATION_SMS_ENABLED"],
        message: "NOTIFICATION_SMS_ENABLED requires NOTIFICATION_ENABLED=true",
      });
    }
  })
  .transform((env) => ({
    ...env,
    // Resolve the effective log level once so consumers read a concrete value.
    LOG_LEVEL: env.LOG_LEVEL ?? (env.NODE_ENV === "production" ? "info" : "debug"),
  }));

export type Env = z.infer<typeof envSchema>;

/**
 * `@nestjs/config` validate hook. The returned object becomes the config source,
 * so downstream reads get already-coerced values (numbers, arrays, ...).
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }

  return result.data;
}
