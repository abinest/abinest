import {
  type AuthUser,
  ErrorCode,
  type ResolvedSystemSettings,
  SYSTEM_SETTING_GROUPS,
  type SecretState,
  type SystemSettingGroup,
  systemSettingDefaults,
  systemSettingGroupSchema,
  systemSettingPatchSchema,
  type SystemSettings,
  systemSettingSecretFields,
  type SystemSettingsResponse,
  systemSettingValuesSchema,
} from "@abinest/contracts";
import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { ZodValidationException } from "nestjs-zod";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

import { SettingsCipher } from "./settings-cipher";
import {
  type EncryptedSecret,
  type RuntimeSystemSettings,
  SYSTEM_SETTINGS_CHANGED_EVENT,
  type SystemSettingsChangedEvent,
} from "./system-settings.types";

interface StoredSecret {
  stored: EncryptedSecret;
  state: SecretState["state"];
}

/** Group-agnostic snapshot entry; the typed view is restored in `get`. */
interface Entry {
  values: Record<string, unknown>;
  secrets: Partial<Record<string, StoredSecret>>;
  plaintext: Record<string, string>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Instance-wide settings (design D3). Every row is loaded once at boot into a snapshot that
 * consumers read synchronously; writes go to the database first, then replace the snapshot entry.
 */
const MAIL_DEPENDENT_SWITCHES: Partial<
  Record<SystemSettingGroup, { field: string; label: string }>
> = {
  notifications: { field: "emailEnabled", label: "Notification email" },
  security: { field: "emailVerificationRequired", label: "Email verification" },
};

@Injectable()
export class SystemSettingsService implements OnModuleInit {
  private readonly logger = new Logger(SystemSettingsService.name);
  private readonly snapshot = new Map<SystemSettingGroup, Entry>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: SettingsCipher,
    private readonly config: AppConfigService,
    private readonly events: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    const rows = await this.prisma.systemSetting.findMany({ select: { key: true, value: true } });
    const stored = new Map(rows.map((row) => [row.key, row.value]));
    for (const group of SYSTEM_SETTING_GROUPS) {
      this.snapshot.set(group, this.buildEntry(group, stored.get(group)));
    }
  }

  /** Current values with decrypted secrets. Unset or unreadable secrets are `undefined`. */
  get<G extends SystemSettingGroup>(group: G): RuntimeSystemSettings<G> {
    const entry = this.entry(group);
    // Safe: `buildEntry` validated `values` with group G's schema, and `plaintext` only holds
    // group G's secret fields.
    return { ...entry.values, ...entry.plaintext } as RuntimeSystemSettings<G>;
  }

  get secretsWritable(): boolean {
    return this.cipher.writable;
  }

  read(version: string): SystemSettingsResponse {
    const settings = Object.fromEntries(
      SYSTEM_SETTING_GROUPS.map((group) => [group, this.redacted(group)]),
    );
    return {
      // Safe: one redacted entry per group of the closed set.
      settings: settings as unknown as SystemSettings,
      secretsWritable: this.cipher.writable,
      runtime: {
        version,
        nodeEnv: this.config.nodeEnv,
        storageDriver: this.config.storageDriver,
        notificationBackend: this.config.redisUrl ? "redis" : "in-process",
        realtimeRedisEnabled: this.config.realtimeRedisEnabled,
        callsConfigured: this.config.callsConfigured,
      },
    };
  }

  async patch(
    rawGroup: string,
    body: unknown,
    caller: AuthUser,
  ): Promise<ResolvedSystemSettings<SystemSettingGroup>> {
    const groupResult = systemSettingGroupSchema.safeParse(rawGroup);
    if (!groupResult.success) {
      throw new AppException(ErrorCode.NOT_FOUND, { detail: "Unknown settings group." });
    }
    const group = groupResult.data;

    const patchResult = systemSettingPatchSchema(group).safeParse(body);
    if (!patchResult.success) {
      throw new ZodValidationException(patchResult.error);
    }
    // Safe: the patch schema is a strict object, so its output is a plain record.
    const patch = patchResult.data as Record<string, unknown>;
    const secretFields: readonly string[] = systemSettingSecretFields(group);
    const current = this.entry(group);

    const valuePatch = Object.fromEntries(
      Object.entries(patch).filter(([field]) => !secretFields.includes(field)),
    );
    const mergedResult = systemSettingValuesSchema(group).safeParse({
      ...current.values,
      ...valuePatch,
    });
    if (!mergedResult.success) {
      throw new ZodValidationException(mergedResult.error);
    }
    this.assertRequiresMail(group, patch);

    const stored: Record<string, unknown> = { ...mergedResult.data };
    for (const field of secretFields) {
      const next = patch[field];
      if (typeof next === "string") {
        stored[field] = this.cipher.encrypt(next);
      } else if (next === undefined && current.secrets[field]) {
        stored[field] = current.secrets[field].stored;
      }
    }

    // Safe: `stored` is built from validated JSON-compatible values and encrypted envelopes.
    const value = stored as Prisma.InputJsonValue;
    await this.prisma.systemSetting.upsert({
      where: { key: group },
      create: { key: group, value, updatedById: caller.userId },
      update: { value, updatedById: caller.userId },
    });

    this.snapshot.set(group, this.buildEntry(group, stored));
    this.events.emit(SYSTEM_SETTINGS_CHANGED_EVENT, { group } satisfies SystemSettingsChangedEvent);
    return this.redacted(group);
  }

  /** These switches ride on mail, so they cannot be switched on while mail is off. */
  private assertRequiresMail(group: SystemSettingGroup, patch: Record<string, unknown>): void {
    const rule = MAIL_DEPENDENT_SWITCHES[group];
    if (!rule || patch[rule.field] !== true || this.get("mail").enabled) {
      return;
    }
    throw new AppException(ErrorCode.VALIDATION_FAILED, {
      detail: `${rule.label} cannot be enabled.`,
      errors: [{ path: rule.field, message: "Requires mail to be enabled" }],
    });
  }

  private redacted<G extends SystemSettingGroup>(group: G): ResolvedSystemSettings<G> {
    const entry = this.entry(group);
    const states = Object.fromEntries(
      systemSettingSecretFields(group).map((field: string) => [
        field,
        { state: entry.secrets[field]?.state ?? "unset" } satisfies SecretState,
      ]),
    );
    // Safe: validated values of group G plus one SecretState per secret field of G.
    return { ...entry.values, ...states } as ResolvedSystemSettings<G>;
  }

  private entry(group: SystemSettingGroup): Entry {
    const entry = this.snapshot.get(group);
    if (!entry) {
      throw new Error(`System settings read before load: ${group}`);
    }
    return entry;
  }

  private buildEntry(group: SystemSettingGroup, raw: unknown): Entry {
    const defaults: Record<string, unknown> = systemSettingDefaults(group);
    const empty: Entry = { values: defaults, secrets: {}, plaintext: {} };
    if (raw === undefined) {
      return empty;
    }
    if (!isPlainObject(raw)) {
      this.logger.warn(`Invalid stored system settings group "${group}"; using defaults.`);
      return empty;
    }

    const secretFields: readonly string[] = systemSettingSecretFields(group);
    const valueFields = Object.fromEntries(
      Object.entries(raw).filter(([field]) => !secretFields.includes(field)),
    );
    const parsed = systemSettingValuesSchema(group).safeParse({ ...defaults, ...valueFields });
    if (!parsed.success) {
      this.logger.warn(`Invalid stored system settings group "${group}"; using defaults.`);
      return empty;
    }

    const entry: Entry = { values: { ...parsed.data }, secrets: {}, plaintext: {} };
    for (const field of secretFields) {
      const storedSecret = raw[field];
      if (storedSecret === undefined || !this.cipher.isEncrypted(storedSecret)) {
        continue;
      }
      const decrypted = this.cipher.decrypt(storedSecret);
      entry.secrets[field] = { stored: storedSecret, state: decrypted.state };
      if (decrypted.state === "set") {
        entry.plaintext[field] = decrypted.value;
      }
    }
    return entry;
  }
}
