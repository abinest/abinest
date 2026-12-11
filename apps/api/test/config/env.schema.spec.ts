import { validateEnv } from "../../src/config/env.schema";

const baseEnv = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/dbname",
  APP_SECRET: "x".repeat(32),
};

describe("validateEnv APP_SECRET", () => {
  const { APP_SECRET: _secret, ...withoutSecret } = baseEnv;

  it("rejects a missing or empty secret", () => {
    expect(() => validateEnv(withoutSecret)).toThrow(/APP_SECRET/);
    expect(() => validateEnv({ ...baseEnv, APP_SECRET: "" })).toThrow(/APP_SECRET/);
  });

  it("rejects a 31-character secret", () => {
    expect(() => validateEnv({ ...baseEnv, APP_SECRET: "x".repeat(31) })).toThrow(
      /APP_SECRET must be at least 32 characters/,
    );
  });

  it("does not accept the old name", () => {
    expect(() => validateEnv({ ...withoutSecret, JWT_ACCESS_SECRET: "x".repeat(32) })).toThrow(
      /APP_SECRET/,
    );
  });

  it("accepts a 32-character secret and drops the removed variables", () => {
    const env = validateEnv({
      ...baseEnv,
      JWT_ACCESS_SECRET: "y".repeat(32),
      SETTINGS_ENCRYPTION_KEY: "k".repeat(32),
    });

    expect(env.APP_SECRET).toBe("x".repeat(32));
    expect(env).not.toHaveProperty("JWT_ACCESS_SECRET");
    expect(env).not.toHaveProperty("SETTINGS_ENCRYPTION_KEY");
  });
});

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
  it("ignores leftover registry variables, which moved to system settings", () => {
    const env = validateEnv({
      ...baseEnv,
      PLUGIN_REGISTRY_REPO: "not-a-repo",
      PLUGIN_REGISTRY_TOKEN: "github_pat_x",
      PLUGIN_REGISTRY_CACHE_TTL_SECONDS: "-1",
    });
    expect(env).not.toHaveProperty("PLUGIN_REGISTRY_REPO");
    expect(env).not.toHaveProperty("PLUGIN_REGISTRY_TOKEN");
    expect(env).not.toHaveProperty("PLUGIN_REGISTRY_CACHE_TTL_SECONDS");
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
  it("ignores leftover session variables, which moved to system settings", () => {
    const env = validateEnv({ ...baseEnv, SESSION_TTL_DAYS: "30", SESSION_IDLE_HOURS: "abc" });
    expect(env).not.toHaveProperty("SESSION_TTL_DAYS");
    expect(env).not.toHaveProperty("SESSION_IDLE_HOURS");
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
  it("ignores a leftover UPDATE_CHECK_ENABLED, which moved to system settings", () => {
    const env = validateEnv({ ...baseEnv, UPDATE_CHECK_ENABLED: "yes" });
    expect(env).not.toHaveProperty("UPDATE_CHECK_ENABLED");
  });
});

describe("validateEnv variables moved to system settings", () => {
  it("ignores leftover values, even invalid ones, without logging", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const leftovers = {
      MAIL_ENABLED: "true",
      MAIL_HOST: "smtp.example.com",
      MAIL_PORT: "not-a-port",
      MAIL_SECURE: "maybe",
      MAIL_USER: "mailer",
      MAIL_PASSWORD: "hunter2-long",
      MAIL_FROM: "",
      MAIL_APP_NAME: "Acme",
      NOTIFICATION_EMAIL_ENABLED: "true",
      STORAGE_PRESIGN_EXPIRES_SECONDS: "-5",
    };

    const env = validateEnv({ ...baseEnv, ...leftovers });

    for (const name of Object.keys(leftovers)) {
      expect(env).not.toHaveProperty(name);
    }
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
    error.mockRestore();
  });
});

describe("validateEnv notifications and Redis", () => {
  it("ignores a leftover NOTIFICATION_ENABLED, with or without Redis", () => {
    const env = validateEnv({ ...baseEnv, NOTIFICATION_ENABLED: "true" });

    expect(env).not.toHaveProperty("NOTIFICATION_ENABLED");
    expect(env.REDIS_URL).toBeUndefined();
  });

  it("keeps REDIS_URL optional, treating an empty string as unset", () => {
    expect(validateEnv(baseEnv).REDIS_URL).toBeUndefined();
    expect(validateEnv({ ...baseEnv, REDIS_URL: "" }).REDIS_URL).toBeUndefined();
    expect(validateEnv({ ...baseEnv, REDIS_URL: "redis://localhost:6379" }).REDIS_URL).toBe(
      "redis://localhost:6379",
    );
  });

  it("still requires REDIS_URL for the realtime adapter", () => {
    expect(() => validateEnv({ ...baseEnv, REALTIME_REDIS_ENABLED: "true" })).toThrow(
      /REDIS_URL is required when REALTIME_REDIS_ENABLED=true/,
    );
  });

  it("accepts the SMS flag on its own", () => {
    expect(
      validateEnv({ ...baseEnv, NOTIFICATION_SMS_ENABLED: "true" }).NOTIFICATION_SMS_ENABLED,
    ).toBe(true);
  });
});

describe("validateEnv storage driver", () => {
  const s3Env = {
    STORAGE_DRIVER: "s3",
    STORAGE_ENDPOINT: "http://localhost:9000",
    STORAGE_ACCESS_KEY_ID: "access",
    STORAGE_SECRET_ACCESS_KEY: "secret",
    STORAGE_BUCKET: "uploads",
  };

  it("defaults to fs, treating an empty string as unset", () => {
    expect(validateEnv(baseEnv).STORAGE_DRIVER).toBe("fs");
    expect(validateEnv({ ...baseEnv, STORAGE_DRIVER: "" }).STORAGE_DRIVER).toBe("fs");
  });

  it("rejects an unknown driver", () => {
    expect(() => validateEnv({ ...baseEnv, STORAGE_DRIVER: "gcs" })).toThrow(/STORAGE_DRIVER/);
  });

  it("accepts fs without any S3 variable", () => {
    const env = validateEnv({ ...baseEnv, STORAGE_DRIVER: "fs" });

    expect(env.STORAGE_BUCKET).toBeUndefined();
    expect(env.STORAGE_DIR).toBeUndefined();
  });

  it("accepts a STORAGE_DIR override", () => {
    expect(validateEnv({ ...baseEnv, STORAGE_DIR: "/srv/abinest" }).STORAGE_DIR).toBe(
      "/srv/abinest",
    );
  });

  it("accepts s3 with every connection variable", () => {
    const env = validateEnv({ ...baseEnv, ...s3Env });

    expect(env.STORAGE_DRIVER).toBe("s3");
    expect(env.STORAGE_REGION).toBe("us-east-1");
    expect(env.STORAGE_FORCE_PATH_STYLE).toBe(true);
  });

  it("requires each S3 connection variable when the driver is s3", () => {
    expect(() => validateEnv({ ...baseEnv, ...s3Env, STORAGE_BUCKET: "" })).toThrow(
      /STORAGE_BUCKET is required when STORAGE_DRIVER=s3/,
    );
    expect(() => validateEnv({ ...baseEnv, STORAGE_DRIVER: "s3" })).toThrow(
      /STORAGE_ENDPOINT[\s\S]*STORAGE_ACCESS_KEY_ID[\s\S]*STORAGE_SECRET_ACCESS_KEY[\s\S]*STORAGE_BUCKET/,
    );
  });

  it("ignores leftover STORAGE_ENABLED and STORAGE_PUBLIC_URL without logging", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const leftovers = { STORAGE_ENABLED: "maybe", STORAGE_PUBLIC_URL: "not-a-url" };

    const env = validateEnv({ ...baseEnv, ...leftovers });

    expect(env).not.toHaveProperty("STORAGE_ENABLED");
    expect(env).not.toHaveProperty("STORAGE_PUBLIC_URL");
    expect(env.STORAGE_DRIVER).toBe("fs");
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
    error.mockRestore();
  });
});

describe("validateEnv voice calls", () => {
  const liveKit = {
    LIVEKIT_URL: "http://livekit:7880",
    LIVEKIT_API_KEY: "key",
    LIVEKIT_API_SECRET: "secret",
  };
  const names = Object.keys(liveKit) as (keyof typeof liveKit)[];

  it("accepts none of the variables, including empty strings", () => {
    const unset = validateEnv(baseEnv);
    const empty = validateEnv({
      ...baseEnv,
      ...Object.fromEntries(names.map((name) => [name, ""])),
    });

    for (const name of names) {
      expect(unset[name]).toBeUndefined();
      expect(empty[name]).toBeUndefined();
    }
  });

  it("accepts all of the variables", () => {
    expect(validateEnv({ ...baseEnv, ...liveKit })).toMatchObject(liveKit);
  });

  it.each(names)("names %s when it is the only one missing", (missing) => {
    expect(() => validateEnv({ ...baseEnv, ...liveKit, [missing]: "" })).toThrow(
      `${missing} is required when any LIVEKIT_* variable is set`,
    );
  });

  it("names every other variable when only one is set", () => {
    let message = "";
    try {
      validateEnv({ ...baseEnv, LIVEKIT_API_KEY: "key" });
    } catch (error) {
      message = (error as Error).message;
    }

    for (const name of ["LIVEKIT_URL", "LIVEKIT_API_SECRET"]) {
      expect(message).toContain(`${name} is required`);
    }
  });

  it.each(["http", "https", "ws", "wss"])("accepts a %s LiveKit URL", (scheme) => {
    const url = `${scheme}://media.example.com`;

    expect(validateEnv({ ...baseEnv, ...liveKit, LIVEKIT_URL: url }).LIVEKIT_URL).toBe(url);
  });

  it.each(["not a url", "livekit:7880"])("rejects %s as a LiveKit URL", (url) => {
    expect(() => validateEnv({ ...baseEnv, ...liveKit, LIVEKIT_URL: url })).toThrow("LIVEKIT_URL");
  });

  it.each(["wss://chat.example.com/livekit", "not a url"])(
    "boots with only a leftover LIVEKIT_PUBLIC_URL of %s and does not read it",
    (leftover) => {
      const env = validateEnv({ ...baseEnv, LIVEKIT_PUBLIC_URL: leftover });

      expect(env.LIVEKIT_URL).toBeUndefined();
      expect(env).not.toHaveProperty("LIVEKIT_PUBLIC_URL");
    },
  );
});
