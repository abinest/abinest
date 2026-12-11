import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  SYSTEM_SETTING_GROUPS,
  systemSettingDefaults,
  systemSettingGroupSchema,
  systemSettingPatchSchema,
  systemSettingSecretFields,
  systemSettingsResponseSchema,
  systemSettingValuesSchema,
  securityPasswordComplexity,
} from "../../src/system/settings.schema";

function valid<G extends (typeof SYSTEM_SETTING_GROUPS)[number]>(
  group: G,
  overrides: Record<string, unknown>,
): boolean {
  return systemSettingValuesSchema(group).safeParse({
    ...systemSettingDefaults(group),
    ...overrides,
  }).success;
}

describe("system settings registry", () => {
  it("has exactly the closed group set", () => {
    assert.deepEqual([...SYSTEM_SETTING_GROUPS].sort(), [
      "access",
      "calls",
      "diagnostics",
      "files",
      "general",
      "mail",
      "notifications",
      "plugins",
      "security",
      "updates",
    ]);
    assert.equal(systemSettingGroupSchema.safeParse("theme").success, false);
  });

  it("defaults match the spec and validate", () => {
    assert.deepEqual(systemSettingDefaults("general"), { appName: "abinest" });
    assert.deepEqual(systemSettingDefaults("security"), {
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
    });
    assert.deepEqual(systemSettingDefaults("mail"), {
      enabled: false,
      host: null,
      port: 587,
      secure: false,
      user: "",
      from: "abinest <noreply@localhost>",
    });
    assert.deepEqual(systemSettingDefaults("notifications"), { emailEnabled: false });
    assert.deepEqual(systemSettingDefaults("plugins"), {
      registryRepo: "abinest/plugin-registry",
      registryCacheTtlSeconds: 300,
    });
    assert.deepEqual(systemSettingDefaults("updates"), { checkEnabled: true });
    assert.deepEqual(systemSettingDefaults("calls"), { enabled: true });
    assert.deepEqual(systemSettingDefaults("diagnostics"), { logLevel: null });
    assert.deepEqual(systemSettingDefaults("files"), {
      maxByteSize: 10_485_760,
      allowedExtensions: null,
      maxAttachments: null,
    });
    assert.deepEqual(systemSettingDefaults("access"), {
      registration: "open",
      allowedEmailDomains: null,
      projectCreation: "everyone",
      maxJoinLinkDuration: "unlimited",
    });
    for (const group of SYSTEM_SETTING_GROUPS) {
      assert.equal(valid(group, {}), true, group);
    }
  });

  it("returns a fresh defaults object each time", () => {
    const first = systemSettingDefaults("security");
    first.sessionTtlDays = 99;
    assert.equal(systemSettingDefaults("security").sessionTtlDays, 7);
  });

  it("lists secrets per group", () => {
    assert.deepEqual(systemSettingSecretFields("mail"), ["password"]);
    assert.deepEqual(systemSettingSecretFields("plugins"), ["registryToken"]);
    assert.deepEqual(systemSettingSecretFields("security"), []);
  });
});

describe("system settings validation bounds", () => {
  it("general.appName is 1 to 60 characters", () => {
    assert.equal(valid("general", { appName: "" }), false);
    assert.equal(valid("general", { appName: "a".repeat(60) }), true);
    assert.equal(valid("general", { appName: "a".repeat(61) }), false);
  });

  it("security ranges and idle within TTL", () => {
    assert.equal(valid("security", { sessionTtlDays: 0 }), false);
    assert.equal(valid("security", { sessionTtlDays: 365 }), true);
    assert.equal(valid("security", { sessionTtlDays: 366 }), false);
    assert.equal(valid("security", { sessionIdleHours: 0 }), false);
    assert.equal(valid("security", { sessionTtlDays: 30, sessionIdleHours: 720 }), true);
    assert.equal(valid("security", { sessionTtlDays: 30, sessionIdleHours: 721 }), false);
    assert.equal(valid("security", { sessionTtlDays: 1, sessionIdleHours: 48 }), false);
    assert.equal(valid("security", { sessionTtlDays: 1, sessionIdleHours: 24 }), true);
    assert.equal(valid("security", { sessionTtlDays: 1.5 }), false);
  });

  it("security.emailVerificationRequired is a boolean that can be patched alone", () => {
    assert.equal(valid("security", { emailVerificationRequired: true }), true);
    assert.equal(valid("security", { emailVerificationRequired: "true" }), false);
    assert.equal(
      systemSettingPatchSchema("security").safeParse({ emailVerificationRequired: true }).success,
      true,
    );
  });

  it("mail port, from, and host when enabled", () => {
    assert.equal(valid("mail", { port: 0 }), false);
    assert.equal(valid("mail", { port: 65535 }), true);
    assert.equal(valid("mail", { port: 70000 }), false);
    assert.equal(valid("mail", { from: "" }), false);
    assert.equal(valid("mail", { enabled: true }), false);
    assert.equal(valid("mail", { enabled: true, host: "smtp.example.com" }), true);
  });

  it("plugins repo shape and non-negative TTL", () => {
    assert.equal(valid("plugins", { registryRepo: "not-a-repo" }), false);
    assert.equal(valid("plugins", { registryRepo: "acme/registry" }), true);
    assert.equal(valid("plugins", { registryCacheTtlSeconds: 0 }), true);
    assert.equal(valid("plugins", { registryCacheTtlSeconds: -1 }), false);
  });

  it("diagnostics.logLevel is a level without silent, or null", () => {
    for (const logLevel of ["fatal", "error", "warn", "info", "debug", "trace", null]) {
      assert.equal(valid("diagnostics", { logLevel }), true, String(logLevel));
    }
    assert.equal(valid("diagnostics", { logLevel: "silent" }), false);
    assert.equal(valid("diagnostics", { logLevel: "" }), false);
    assert.equal(
      systemSettingPatchSchema("diagnostics").safeParse({ logLevel: null }).success,
      true,
    );
  });

  it("files.maxByteSize stays between 1 MiB and 2047 MiB", () => {
    assert.equal(valid("files", { maxByteSize: 1_048_575 }), false);
    assert.equal(valid("files", { maxByteSize: 1_048_576 }), true);
    assert.equal(valid("files", { maxByteSize: 2_146_435_072 }), true);
    assert.equal(valid("files", { maxByteSize: 2_146_435_073 }), false);
    assert.equal(valid("files", { maxByteSize: 2_000_000.5 }), false);
    assert.equal(valid("files", { maxByteSize: null }), false);
  });

  it("files.maxAttachments is at least 1, or null", () => {
    assert.equal(valid("files", { maxAttachments: 0 }), false);
    assert.equal(valid("files", { maxAttachments: 1 }), true);
    assert.equal(valid("files", { maxAttachments: 1.5 }), false);
    assert.equal(valid("files", { maxAttachments: null }), true);
  });

  it("files.allowedExtensions holds unique bare lowercase entries, or null", () => {
    const entries = (count: number) => Array.from({ length: count }, (_, index) => `x${index}`);
    assert.equal(valid("files", { allowedExtensions: null }), true);
    assert.equal(valid("files", { allowedExtensions: ["pdf", "7z", "c++", "a_b-c"] }), true);
    assert.equal(valid("files", { allowedExtensions: ["a".repeat(32)] }), true);
    assert.equal(valid("files", { allowedExtensions: entries(200) }), true);
    for (const allowedExtensions of [
      [],
      [".pdf"],
      ["PDF"],
      ["pdf", "pdf"],
      ["tar.gz"],
      ["_pdf"],
      [""],
      ["a".repeat(33)],
      entries(201),
    ]) {
      assert.equal(
        valid("files", { allowedExtensions }),
        false,
        JSON.stringify(allowedExtensions).slice(0, 60),
      );
    }
    assert.equal(
      systemSettingPatchSchema("files").safeParse({ allowedExtensions: ["pdf", "pdf"] }).success,
      false,
    );
    assert.equal(
      systemSettingPatchSchema("files").safeParse({
        allowedExtensions: null,
        maxAttachments: null,
      }).success,
      true,
    );
  });

  it("access modes and join link limit are closed sets", () => {
    for (const registration of ["open", "invitation", "closed"]) {
      assert.equal(valid("access", { registration }), true, registration);
    }
    assert.equal(valid("access", { registration: "approval" }), false);
    assert.equal(valid("access", { projectCreation: "admins" }), true);
    assert.equal(valid("access", { projectCreation: "nobody" }), false);
    assert.equal(valid("access", { maxJoinLinkDuration: "7d" }), true);
    assert.equal(valid("access", { maxJoinLinkDuration: "2d" }), false);
    assert.equal(valid("access", { maxJoinLinkDuration: null }), false);
    assert.equal(
      systemSettingPatchSchema("access").safeParse({ projectCreation: "admins" }).success,
      true,
    );
  });

  it("access.allowedEmailDomains holds unique bare lowercase domains, or null", () => {
    const entries = (count: number) => Array.from({ length: count }, (_, index) => `d${index}.com`);
    const longest = `${"a".repeat(249)}.com`;
    for (const allowedEmailDomains of [
      null,
      ["acme.com", "mail.acme.com", "a-b.co.uk", "xn--bcher-kva.example"],
      [longest],
      entries(100),
    ]) {
      assert.equal(
        valid("access", { allowedEmailDomains }),
        true,
        JSON.stringify(allowedEmailDomains).slice(0, 60),
      );
    }
    for (const allowedEmailDomains of [
      [],
      ["@acme.com"],
      ["*.acme.com"],
      ["ACME.com"],
      [" acme.com"],
      ["acme.com", "acme.com"],
      ["acme"],
      ["acme..com"],
      [".acme.com"],
      ["acme.com."],
      ["-acme.com"],
      ["acme-.com"],
      ["ali@acme.com"],
      [""],
      [`a${longest}`],
      entries(101),
    ]) {
      assert.equal(
        valid("access", { allowedEmailDomains }),
        false,
        JSON.stringify(allowedEmailDomains).slice(0, 60),
      );
    }
    assert.equal(
      systemSettingPatchSchema("access").safeParse({ allowedEmailDomains: [] }).success,
      false,
    );
  });

  it("rejects unknown fields on the full schema", () => {
    assert.equal(valid("updates", { interval: 5 }), false);
  });
});

describe("security password field bounds", () => {
  it("passwordMinLength stays within the fixed 8 to 128 limit", () => {
    assert.equal(valid("security", { passwordMinLength: 7 }), false);
    assert.equal(valid("security", { passwordMinLength: 8 }), true);
    assert.equal(valid("security", { passwordMinLength: 128 }), true);
    assert.equal(valid("security", { passwordMinLength: 129 }), false);
  });

  it("passwordHistoryCount is 0 to 24", () => {
    assert.equal(valid("security", { passwordHistoryCount: -1 }), false);
    assert.equal(valid("security", { passwordHistoryCount: 0 }), true);
    assert.equal(valid("security", { passwordHistoryCount: 24 }), true);
    assert.equal(valid("security", { passwordHistoryCount: 25 }), false);
  });

  it("passwordExpiryDays is 1 to 3650 or null", () => {
    assert.equal(valid("security", { passwordExpiryDays: 0 }), false);
    assert.equal(valid("security", { passwordExpiryDays: 1 }), true);
    assert.equal(valid("security", { passwordExpiryDays: 3650 }), true);
    assert.equal(valid("security", { passwordExpiryDays: 3651 }), false);
    assert.equal(valid("security", { passwordExpiryDays: null }), true);
  });

  it("requires booleans and rejects unknown fields", () => {
    assert.equal(valid("security", { passwordRequireDigit: "yes" }), false);
    assert.equal(valid("security", { passwordRequireEmoji: true }), false);
  });

  it("patches null expiry and partial bodies", () => {
    const patch = systemSettingPatchSchema("security");
    assert.equal(patch.safeParse({ passwordExpiryDays: null }).success, true);
    assert.equal(patch.safeParse({ passwordRequireDigit: true }).success, true);
    assert.equal(patch.safeParse({ passwordHistoryCount: null }).success, false);
  });
});

describe("security sign-in protection bounds", () => {
  const ranges = [
    ["maxFailedLogins", 3, 10],
    ["lockoutMinutes", 5, 30],
    ["maxFailedLoginsPerIp", 20, 1000],
    ["maxRegistrationsPerIp", 1, 1000],
    ["maxFailedPasswordChanges", 3, 10],
  ] as const;

  for (const [field, min, max] of ranges) {
    it(`${field} is an integer from ${min} to ${max}`, () => {
      assert.equal(valid("security", { [field]: min - 1 }), false);
      assert.equal(valid("security", { [field]: min }), true);
      assert.equal(valid("security", { [field]: max }), true);
      assert.equal(valid("security", { [field]: max + 1 }), false);
      assert.equal(valid("security", { [field]: min + 0.5 }), false);
      assert.equal(valid("security", { [field]: null }), false);
      assert.equal(
        systemSettingPatchSchema("security").safeParse({ [field]: null }).success,
        false,
      );
    });
  }
});

describe("securityPasswordComplexity", () => {
  it("drops the password prefix and every other security field", () => {
    assert.deepEqual(
      securityPasswordComplexity({
        ...systemSettingDefaults("security"),
        passwordMinLength: 12,
        passwordRequireDigit: true,
      }),
      {
        minLength: 12,
        requireUppercase: false,
        requireLowercase: false,
        requireDigit: true,
        requireSymbol: false,
      },
    );
  });
});

describe("system settings patch schemas", () => {
  it("rejects an empty body and unknown fields", () => {
    assert.equal(systemSettingPatchSchema("general").safeParse({}).success, false);
    assert.equal(systemSettingPatchSchema("updates").safeParse({ interval: 5 }).success, false);
  });

  it("accepts a partial body", () => {
    assert.equal(
      systemSettingPatchSchema("security").safeParse({ sessionIdleHours: 8 }).success,
      true,
    );
  });

  it("accepts a string or null only for secret fields", () => {
    const mail = systemSettingPatchSchema("mail");
    assert.equal(mail.safeParse({ password: "hunter2-long" }).success, true);
    assert.equal(mail.safeParse({ password: null }).success, true);
    assert.equal(mail.safeParse({ password: "" }).success, false);
    assert.equal(mail.safeParse({ host: null }).success, true);
    assert.equal(mail.safeParse({ port: null }).success, false);
    assert.equal(
      systemSettingPatchSchema("plugins").safeParse({ registryToken: null }).success,
      true,
    );
    assert.equal(
      systemSettingPatchSchema("security").safeParse({ sessionTtlDays: null }).success,
      false,
    );
  });
});

describe("system settings response runtime", () => {
  const settings = Object.fromEntries(
    SYSTEM_SETTING_GROUPS.map((group) => [
      group,
      {
        ...systemSettingDefaults(group),
        ...Object.fromEntries(
          systemSettingSecretFields(group).map((field: string) => [field, { state: "unset" }]),
        ),
      },
    ]),
  );
  const runtime = {
    version: "1.2.3",
    nodeEnv: "production",
    storageDriver: "fs",
    notificationBackend: "in-process",
    realtimeRedisEnabled: false,
    callsConfigured: false,
  };
  const response = (overrides: Record<string, unknown>) => ({
    settings,
    runtime: { ...runtime, ...overrides },
  });

  it("accepts both storage drivers and nothing else", () => {
    for (const storageDriver of ["fs", "s3"]) {
      assert.equal(
        systemSettingsResponseSchema.safeParse(response({ storageDriver })).success,
        true,
        storageDriver,
      );
    }
    for (const overrides of [
      { storageDriver: "gcs" },
      { storageDriver: undefined },
      { storageEnabled: true },
    ]) {
      assert.equal(
        systemSettingsResponseSchema.safeParse(response(overrides)).success,
        false,
        JSON.stringify(overrides),
      );
    }
  });

  it("requires the callsConfigured flag", () => {
    assert.equal(
      systemSettingsResponseSchema.safeParse(response({ callsConfigured: undefined })).success,
      false,
    );
  });

  it("accepts both notification backends", () => {
    for (const notificationBackend of ["redis", "in-process"]) {
      assert.equal(
        systemSettingsResponseSchema.safeParse(response({ notificationBackend })).success,
        true,
        notificationBackend,
      );
    }
  });

  it("rejects an unknown backend and the removed notificationsEnabled flag", () => {
    assert.equal(
      systemSettingsResponseSchema.safeParse(response({ notificationBackend: "memory" })).success,
      false,
    );
    assert.equal(
      systemSettingsResponseSchema.safeParse(response({ notificationsEnabled: true })).success,
      false,
    );
  });
});
