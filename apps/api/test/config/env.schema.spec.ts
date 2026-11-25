import { validateEnv } from "../../src/config/env.schema";

const baseEnv = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/dbname",
  JWT_ACCESS_SECRET: "x".repeat(32),
};

describe("validateEnv admin bootstrap", () => {
  it("accepts both admin variables unset, including empty strings", () => {
    const env = validateEnv({ ...baseEnv, ADMIN_EMAIL: "", ADMIN_PASSWORD: "" });

    expect(env.ADMIN_EMAIL).toBeUndefined();
    expect(env.ADMIN_PASSWORD).toBeUndefined();
  });

  it("rejects when only one admin variable is set", () => {
    expect(() => validateEnv({ ...baseEnv, ADMIN_EMAIL: "admin@example.com" })).toThrow(
      /ADMIN_PASSWORD is required when ADMIN_EMAIL is set/,
    );
    expect(() => validateEnv({ ...baseEnv, ADMIN_PASSWORD: "password-123" })).toThrow(
      /ADMIN_EMAIL is required when ADMIN_PASSWORD is set/,
    );
  });

  it("rejects an invalid admin email", () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "not-an-email",
        ADMIN_PASSWORD: "password-123",
      }),
    ).toThrow(/Invalid environment variables/);
  });

  it("rejects an admin password outside 8 to 128 characters", () => {
    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "short",
      }),
    ).toThrow(/Invalid environment variables/);

    expect(() =>
      validateEnv({
        ...baseEnv,
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "p".repeat(129),
      }),
    ).toThrow(/Invalid environment variables/);
  });

  it("parses a valid admin email and password", () => {
    const env = validateEnv({
      ...baseEnv,
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "password-123",
    });

    expect(env.ADMIN_EMAIL).toBe("admin@example.com");
    expect(env.ADMIN_PASSWORD).toBe("password-123");
  });
});

describe("validateEnv realtime redis", () => {
  it("defaults realtime redis adapter to off", () => {
    const env = validateEnv(baseEnv);
    expect(env.REALTIME_REDIS_ENABLED).toBe(false);
  });

  it("requires REDIS_URL when realtime redis is enabled", () => {
    expect(() => validateEnv({ ...baseEnv, REALTIME_REDIS_ENABLED: "true" })).toThrow(
      /REDIS_URL is required when REALTIME_REDIS_ENABLED=true/,
    );
  });

  it("accepts realtime redis with REDIS_URL", () => {
    const env = validateEnv({
      ...baseEnv,
      REALTIME_REDIS_ENABLED: "true",
      REDIS_URL: "redis://localhost:6379",
    });
    expect(env.REALTIME_REDIS_ENABLED).toBe(true);
    expect(env.REDIS_URL).toBe("redis://localhost:6379");
  });
});

describe("validateEnv plugins dir", () => {
  it("leaves PLUGINS_DIR unset by default", () => {
    const env = validateEnv(baseEnv);
    expect(env.PLUGINS_DIR).toBeUndefined();
  });

  it("accepts an override path", () => {
    const env = validateEnv({ ...baseEnv, PLUGINS_DIR: "/tmp/plugins" });
    expect(env.PLUGINS_DIR).toBe("/tmp/plugins");
  });
});

describe("validateEnv plugin registry", () => {
  it("defaults the repository and TTL and leaves the token unset", () => {
    const env = validateEnv({ ...baseEnv, PLUGIN_REGISTRY_TOKEN: "" });
    expect(env.PLUGIN_REGISTRY_REPO).toBe("abinest/plugin-registry");
    expect(env.PLUGIN_REGISTRY_TOKEN).toBeUndefined();
    expect(env.PLUGIN_REGISTRY_CACHE_TTL_SECONDS).toBe(300);
  });

  it("accepts an explicit repository, token and a zero TTL", () => {
    const env = validateEnv({
      ...baseEnv,
      PLUGIN_REGISTRY_REPO: "acme/plugins.index",
      PLUGIN_REGISTRY_TOKEN: "github_pat_x",
      PLUGIN_REGISTRY_CACHE_TTL_SECONDS: "0",
    });
    expect(env.PLUGIN_REGISTRY_REPO).toBe("acme/plugins.index");
    expect(env.PLUGIN_REGISTRY_TOKEN).toBe("github_pat_x");
    expect(env.PLUGIN_REGISTRY_CACHE_TTL_SECONDS).toBe(0);
  });

  it("rejects a repository that is not owner/name", () => {
    expect(() => validateEnv({ ...baseEnv, PLUGIN_REGISTRY_REPO: "not-a-repo" })).toThrow();
  });

  it("rejects a negative or fractional TTL", () => {
    expect(() => validateEnv({ ...baseEnv, PLUGIN_REGISTRY_CACHE_TTL_SECONDS: "-1" })).toThrow();
    expect(() => validateEnv({ ...baseEnv, PLUGIN_REGISTRY_CACHE_TTL_SECONDS: "1.5" })).toThrow();
  });
});

describe("validateEnv plugins watch", () => {
  it("leaves PLUGINS_WATCH unset by default", () => {
    expect(validateEnv(baseEnv).PLUGINS_WATCH).toBeUndefined();
    expect(validateEnv({ ...baseEnv, PLUGINS_WATCH: "" }).PLUGINS_WATCH).toBeUndefined();
  });

  it("accepts true and false", () => {
    expect(validateEnv({ ...baseEnv, PLUGINS_WATCH: "true" }).PLUGINS_WATCH).toBe("true");
    expect(validateEnv({ ...baseEnv, PLUGINS_WATCH: "false" }).PLUGINS_WATCH).toBe("false");
  });

  it("rejects an invalid value", () => {
    expect(() => validateEnv({ ...baseEnv, PLUGINS_WATCH: "yes" })).toThrow();
  });
});

describe("validateEnv plugin worker limits", () => {
  it("applies defaults", () => {
    const env = validateEnv(baseEnv);
    expect(env.PLUGIN_START_TIMEOUT_MS).toBe(30_000);
    expect(env.PLUGIN_STOP_TIMEOUT_MS).toBe(5_000);
    expect(env.PLUGIN_INVOKE_TIMEOUT_MS).toBe(10_000);
    expect(env.PLUGIN_PING_INTERVAL_MS).toBe(5_000);
    expect(env.PLUGIN_PING_MAX_MISSES).toBe(3);
    expect(env.PLUGIN_WORKER_MAX_OLD_GEN_MB).toBe(256);
  });

  it("coerces numeric strings", () => {
    const env = validateEnv({ ...baseEnv, PLUGIN_INVOKE_TIMEOUT_MS: "2500" });
    expect(env.PLUGIN_INVOKE_TIMEOUT_MS).toBe(2500);
  });

  it.each(["0", "-1", "abc", "1.5"])("rejects %s", (value) => {
    expect(() => validateEnv({ ...baseEnv, PLUGIN_INVOKE_TIMEOUT_MS: value })).toThrow();
  });
});

describe("validateEnv session and CORS", () => {
  it("defaults session absolute and idle TTLs", () => {
    const env = validateEnv(baseEnv);
    expect(env.SESSION_TTL_DAYS).toBe(7);
    expect(env.SESSION_IDLE_HOURS).toBe(12);
  });

  it("rejects production with an empty CORS origin list", () => {
    expect(() => validateEnv({ ...baseEnv, NODE_ENV: "production", CORS_ORIGINS: "" })).toThrow(
      /CORS_ORIGINS must list at least one origin when NODE_ENV=production/,
    );
  });

  it("accepts production with a CORS allowlist", () => {
    const env = validateEnv({
      ...baseEnv,
      NODE_ENV: "production",
      CORS_ORIGINS: "https://app.example.com",
    });
    expect(env.CORS_ORIGINS).toEqual(["https://app.example.com"]);
  });
});

describe("validateEnv update check", () => {
  it("enables the update check when unset", () => {
    expect(validateEnv(baseEnv).UPDATE_CHECK_ENABLED).toBe(true);
  });

  it("disables the update check with false", () => {
    expect(validateEnv({ ...baseEnv, UPDATE_CHECK_ENABLED: "false" }).UPDATE_CHECK_ENABLED).toBe(
      false,
    );
  });

  it("rejects any other value", () => {
    expect(() => validateEnv({ ...baseEnv, UPDATE_CHECK_ENABLED: "yes" })).toThrow(
      /UPDATE_CHECK_ENABLED/,
    );
  });
});

describe("validateEnv SETTINGS_ENCRYPTION_KEY", () => {
  it("is optional, and an empty string counts as unset", () => {
    expect(validateEnv(baseEnv).SETTINGS_ENCRYPTION_KEY).toBeUndefined();
    expect(
      validateEnv({ ...baseEnv, SETTINGS_ENCRYPTION_KEY: "" }).SETTINGS_ENCRYPTION_KEY,
    ).toBeUndefined();
  });

  it("rejects a key shorter than 32 characters", () => {
    expect(() => validateEnv({ ...baseEnv, SETTINGS_ENCRYPTION_KEY: "k".repeat(16) })).toThrow(
      /SETTINGS_ENCRYPTION_KEY must be at least 32 characters/,
    );
  });

  it("accepts a 32-character key", () => {
    expect(
      validateEnv({ ...baseEnv, SETTINGS_ENCRYPTION_KEY: "k".repeat(32) }).SETTINGS_ENCRYPTION_KEY,
    ).toBe("k".repeat(32));
  });
});
