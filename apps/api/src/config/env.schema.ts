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

// The protocol check rejects `livekit:7880`, which parses as a URL with scheme `livekit:`.
const liveKitUrl = z.preprocess(
  emptyToUndefined,
  z.url({ protocol: /^(https?|wss?)$/ }).optional(),
);

const LIVEKIT_VARS = [
  "LIVEKIT_URL",
  "LIVEKIT_PUBLIC_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
] as const;

/**
 * Runtime environment schema. Parsed once at boot; the app fails fast on any
 * invalid/missing variable so misconfiguration never reaches request handling.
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

    STORAGE_DRIVER: z.preprocess(emptyToUndefined, z.enum(["fs", "s3"]).default("fs")),
    // No default here: it is resolved from the package root in AppConfigService.
    STORAGE_DIR: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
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

    // Redis — optional. When set, notification deliveries use a BullMQ queue with retries;
    // also required by the optional Socket.IO adapter.
    REDIS_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    REALTIME_REDIS_ENABLED: boolFromEnv("false"),

    // Notifications are always on.
    NOTIFICATION_QUEUE_NAME: z.string().min(1).default("notifications"),
    NOTIFICATION_SMS_ENABLED: boolFromEnv("false"),

    LIVEKIT_URL: liveKitUrl,
    LIVEKIT_PUBLIC_URL: liveKitUrl,
    LIVEKIT_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
    LIVEKIT_API_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),

    // Plugins directory. The default is resolved from the package root in AppConfigService.
    PLUGINS_DIR: z.preprocess(emptyToUndefined, z.string().min(1).optional()),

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

    if (env.STORAGE_DRIVER === "s3") {
      const required = [
        "STORAGE_ENDPOINT",
        "STORAGE_ACCESS_KEY_ID",
        "STORAGE_SECRET_ACCESS_KEY",
        "STORAGE_BUCKET",
      ] as const;
      for (const name of required) {
        if (!env[name]) {
          ctx.addIssue({
            code: "custom",
            path: [name],
            message: `${name} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
    }

    if (LIVEKIT_VARS.some((name) => env[name])) {
      for (const name of LIVEKIT_VARS) {
        if (!env[name]) {
          ctx.addIssue({
            code: "custom",
            path: [name],
            message: `${name} is required when any LIVEKIT_* variable is set`,
          });
        }
      }
    }

    if (env.REALTIME_REDIS_ENABLED && !env.REDIS_URL) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message: "REDIS_URL is required when REALTIME_REDIS_ENABLED=true",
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
