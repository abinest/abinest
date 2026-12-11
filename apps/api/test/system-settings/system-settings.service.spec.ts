import { type AuthUser, ErrorCode, systemSettingDefaults } from "@abinest/contracts";
import { type EventEmitter2 } from "@nestjs/event-emitter";
import { ZodValidationException } from "nestjs-zod";

import { AppException } from "../../src/common/errors/app.exception";
import { type AppConfigService } from "../../src/config/app-config.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { SettingsCipher } from "../../src/system-settings/settings-cipher";
import { SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { SYSTEM_SETTINGS_CHANGED_EVENT } from "../../src/system-settings/system-settings.types";
import { mockDeriveKey } from "../config/mock-derive-key";

const KEY_A = "a".repeat(32);
const KEY_B = "b".repeat(32);
const admin: AuthUser = { userId: "admin-1", email: "admin@example.com", role: "ADMIN" };

interface Row {
  key: string;
  value: unknown;
}

function setup(options: {
  rows?: Row[];
  key?: string;
  redisUrl?: string;
  storageDriver?: "fs" | "s3";
  upsertError?: Error;
  callsConfigured?: boolean;
}) {
  const config = {
    deriveKey: mockDeriveKey(options.key ?? KEY_A),
    nodeEnv: "production",
    storageDriver: options.storageDriver ?? "fs",
    redisUrl: options.redisUrl,
    realtimeRedisEnabled: false,
    callsConfigured: options.callsConfigured ?? false,
  };
  const upsert = jest.fn(async () => {
    if (options.upsertError) {
      throw options.upsertError;
    }
    return {};
  });
  const prisma = {
    systemSetting: { findMany: jest.fn(async () => options.rows ?? []), upsert },
  };
  const emit = jest.fn();
  // Test doubles: only the members the service touches are provided.
  const appConfig = config as unknown as AppConfigService;
  const service = new SystemSettingsService(
    prisma as unknown as PrismaService,
    new SettingsCipher(appConfig),
    appConfig,
    { emit } as unknown as EventEmitter2,
  );
  return { service, upsert, emit, config };
}

async function loaded(options: Parameters<typeof setup>[0]) {
  const context = setup(options);
  await context.service.onModuleInit();
  return context;
}

async function expectAppError(promise: Promise<unknown>, code: string, status: number) {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(AppException);
  expect((error as AppException).code).toBe(code);
  expect((error as AppException).getStatus()).toBe(status);
  return error as AppException;
}

describe("SystemSettingsService", () => {
  it("resolves every group to its defaults on a fresh install", async () => {
    const { service } = await loaded({});
    const body = service.read("1.2.3");

    expect(body.settings.security).toEqual(systemSettingDefaults("security"));
    expect(body.settings.mail.password).toEqual({ state: "unset" });
    expect(body.settings.plugins.registryToken).toEqual({ state: "unset" });
    expect(body).not.toHaveProperty("secretsWritable");
    expect(body.runtime).toEqual({
      version: "1.2.3",
      nodeEnv: "production",
      storageDriver: "fs",
      notificationBackend: "in-process",
      realtimeRedisEnabled: false,
      callsConfigured: false,
    });
    expect(body.settings.calls).toEqual({ enabled: true });
    expect(body.settings.diagnostics).toEqual({ logLevel: null });
  });

  it("reports calls as configured whatever the calls setting holds", async () => {
    const { service } = await loaded({
      callsConfigured: true,
      rows: [{ key: "calls", value: { enabled: false } }],
    });

    expect(service.read("1.2.3").runtime.callsConfigured).toBe(true);
    expect(service.get("calls").enabled).toBe(false);
  });

  it("saves the calls switch without LiveKit, writing only that row", async () => {
    const { service, upsert } = await loaded({});

    await expect(service.patch("calls", { enabled: false }, admin)).resolves.toEqual({
      enabled: false,
    });
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { key: "calls" } }));
  });

  it("stores a log level and clears it with null", async () => {
    const { service } = await loaded({
      rows: [{ key: "diagnostics", value: { logLevel: "debug" } }],
    });

    await expect(service.patch("diagnostics", { logLevel: null }, admin)).resolves.toEqual({
      logLevel: null,
    });
    expect(service.get("diagnostics").logLevel).toBeNull();
  });

  it("reports the s3 storage driver", async () => {
    const { service } = await loaded({ storageDriver: "s3" });

    expect(service.read("1.2.3").runtime.storageDriver).toBe("s3");
  });

  it("reports the redis backend when REDIS_URL is set", async () => {
    const { service } = await loaded({ redisUrl: "redis://localhost:6379" });

    expect(service.read("1.2.3").runtime.notificationBackend).toBe("redis");
  });

  it("fills a field missing from a stored row with its default", async () => {
    const { service } = await loaded({
      rows: [{ key: "mail", value: { enabled: false, host: "smtp.example.com" } }],
    });

    expect(service.get("mail")).toMatchObject({ host: "smtp.example.com", port: 587 });
  });

  it("falls back to defaults for a corrupt row", async () => {
    const { service } = await loaded({
      rows: [{ key: "security", value: { sessionTtlDays: "abc" } }],
    });

    expect(service.get("security")).toEqual({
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
  });

  it("fills the sign-in protection fields of a row stored without them", async () => {
    const { service, upsert } = await loaded({
      rows: [{ key: "security", value: { sessionTtlDays: 30 } }],
    });

    expect(service.get("security")).toMatchObject({ sessionTtlDays: 30, maxFailedLogins: 5 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("ignores rows stored under the old group keys", async () => {
    const { service, upsert } = await loaded({
      rows: [
        { key: "auth", value: { sessionTtlDays: 30 } },
        { key: "passwordPolicy", value: { minLength: 20 } },
      ],
    });

    expect(service.get("security")).toMatchObject({ sessionTtlDays: 7, passwordMinLength: 8 });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("merges a partial patch over stored values and records the caller", async () => {
    const { service, upsert, emit } = await loaded({
      rows: [{ key: "security", value: { sessionTtlDays: 14, sessionIdleHours: 12 } }],
    });

    const result = await service.patch("security", { sessionIdleHours: 8 }, admin);

    const merged = {
      ...systemSettingDefaults("security"),
      sessionTtlDays: 14,
      sessionIdleHours: 8,
    };
    expect(result).toEqual(merged);
    expect(service.get("security").sessionIdleHours).toBe(8);
    expect(upsert).toHaveBeenCalledWith({
      where: { key: "security" },
      create: {
        key: "security",
        value: merged,
        updatedById: "admin-1",
      },
      update: {
        value: merged,
        updatedById: "admin-1",
      },
    });
    expect(emit).toHaveBeenCalledWith(SYSTEM_SETTINGS_CHANGED_EVENT, { group: "security" });
  });

  it("rejects an unknown group with 404", async () => {
    const { service, upsert } = await loaded({});

    await expectAppError(service.patch("theme", { a: 1 }, admin), ErrorCode.NOT_FOUND, 404);
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty body", "general", {}],
    ["an unknown field", "updates", { interval: 5 }],
    ["idle longer than the TTL", "security", { sessionTtlDays: 1, sessionIdleHours: 48 }],
    ["mail enabled without a host", "mail", { enabled: true }],
    ["an invalid registry repo", "plugins", { registryRepo: "not-a-repo" }],
    ["the silent log level", "diagnostics", { logLevel: "silent" }],
  ])("rejects %s with a validation error and no write", async (_label, group, body) => {
    const { service, upsert } = await loaded({});

    await expect(service.patch(group, body, admin)).rejects.toBeInstanceOf(ZodValidationException);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("keeps the stored password when a patch omits it", async () => {
    const { service, upsert } = await loaded({ key: KEY_A });
    await service.patch("mail", { password: "hunter2-long" }, admin);

    const result = await service.patch("mail", { port: 465 }, admin);

    expect(result.password).toEqual({ state: "set" });
    expect(service.get("mail").password).toBe("hunter2-long");
    const lastValue = (upsert.mock.calls.at(-1) as unknown as [{ update: { value: object } }])[0]
      .update.value;
    expect(JSON.stringify(lastValue)).not.toContain("hunter2-long");
  });

  it("clears a secret with null", async () => {
    const stored = new SettingsCipher({
      deriveKey: mockDeriveKey(KEY_A),
    } as AppConfigService).encrypt("token-value");
    const { service } = await loaded({
      rows: [{ key: "plugins", value: { registryToken: stored } }],
    });

    const result = await service.patch("plugins", { registryToken: null }, admin);

    expect(result.registryToken).toEqual({ state: "unset" });
    expect(service.get("plugins").registryToken).toBeUndefined();
  });

  it("saves a secret on a fresh install", async () => {
    const { service, upsert } = await loaded({});

    const result = await service.patch("mail", { password: "hunter2-long" }, admin);

    expect(result.password).toEqual({ state: "set" });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it("reports a secret stored under another key as unreadable and treats it as unset", async () => {
    const stored = new SettingsCipher({
      deriveKey: mockDeriveKey(KEY_A),
    } as AppConfigService).encrypt("hunter2-long");
    const { service } = await loaded({
      key: KEY_B,
      rows: [{ key: "mail", value: { password: stored } }],
    });

    expect(service.read("1.0.0").settings.mail.password).toEqual({ state: "unreadable" });
    expect(service.get("mail").password).toBeUndefined();

    const result = await service.patch("mail", { password: "new-password" }, admin);
    expect(result.password).toEqual({ state: "set" });
  });

  it("rejects notification email while mail is disabled", async () => {
    const { service, upsert } = await loaded({});

    const error = await expectAppError(
      service.patch("notifications", { emailEnabled: true }, admin),
      ErrorCode.VALIDATION_FAILED,
      422,
    );
    expect(error.fieldErrors?.[0]?.path).toBe("emailEnabled");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("allows notification email while mail is enabled", async () => {
    const { service } = await loaded({
      rows: [{ key: "mail", value: { enabled: true, host: "smtp.example.com" } }],
    });

    await expect(service.patch("notifications", { emailEnabled: true }, admin)).resolves.toEqual({
      emailEnabled: true,
    });
  });

  it("keeps notification email set when mail is switched off later", async () => {
    const { service } = await loaded({
      rows: [
        { key: "mail", value: { enabled: true, host: "smtp.example.com" } },
        { key: "notifications", value: { emailEnabled: true } },
      ],
    });

    await expect(service.patch("mail", { enabled: false }, admin)).resolves.toMatchObject({
      enabled: false,
    });
    expect(service.get("notifications").emailEnabled).toBe(true);
  });

  it("rejects email verification while mail is disabled", async () => {
    const { service, upsert } = await loaded({});

    const error = await expectAppError(
      service.patch("security", { emailVerificationRequired: true }, admin),
      ErrorCode.VALIDATION_FAILED,
      422,
    );
    expect(error.fieldErrors?.[0]?.path).toBe("emailVerificationRequired");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("allows email verification while mail is enabled", async () => {
    const { service } = await loaded({
      rows: [{ key: "mail", value: { enabled: true, host: "smtp.example.com" } }],
    });

    await expect(
      service.patch("security", { emailVerificationRequired: true }, admin),
    ).resolves.toMatchObject({ emailVerificationRequired: true });
  });

  it("keeps email verification set when mail is switched off later", async () => {
    const { service } = await loaded({
      rows: [
        { key: "mail", value: { enabled: true, host: "smtp.example.com" } },
        { key: "security", value: { emailVerificationRequired: true } },
      ],
    });

    await service.patch("mail", { enabled: false }, admin);

    expect(service.get("security").emailVerificationRequired).toBe(true);
  });

  it("does not recheck mail when an unrelated security field is patched", async () => {
    const { service } = await loaded({
      rows: [{ key: "security", value: { emailVerificationRequired: true } }],
    });

    await expect(service.patch("security", { sessionIdleHours: 8 }, admin)).resolves.toMatchObject({
      sessionIdleHours: 8,
      emailVerificationRequired: true,
    });
  });

  it("does not echo a secret in validation errors", async () => {
    const { service } = await loaded({ key: KEY_A });

    const error = await service
      .patch("mail", { password: "hunter2-long", port: 70000 }, admin)
      .then(
        () => undefined,
        (thrown: unknown) => thrown,
      );

    expect(error).toBeInstanceOf(ZodValidationException);
    const zodError = (error as ZodValidationException).getZodError();
    expect(JSON.stringify(zodError)).not.toContain("hunter2-long");
    expect((error as Error).message).not.toContain("hunter2-long");
  });

  it("leaves the snapshot unchanged when the write fails", async () => {
    const { service, emit } = await loaded({ upsertError: new Error("db down") });

    await expect(service.patch("general", { appName: "Acme" }, admin)).rejects.toThrow("db down");
    expect(service.get("general").appName).toBe("abinest");
    expect(emit).not.toHaveBeenCalled();
  });
});
