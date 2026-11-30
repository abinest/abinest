import { join, resolve } from "node:path";

import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { findPackageRoot } from "../plugins/host-versions";

import { type Env } from "./env.schema";

export interface FsStorageConfig {
  driver: "fs";
  dir: string;
}

export interface S3StorageConfig {
  driver: "s3";
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle: boolean;
}

export type StorageConfig = FsStorageConfig | S3StorageConfig;

const S3_CONNECTION_VARS = [
  "STORAGE_ENDPOINT",
  "STORAGE_BUCKET",
  "STORAGE_ACCESS_KEY_ID",
  "STORAGE_SECRET_ACCESS_KEY",
] as const;

export interface LiveKitConfig {
  url: string;
  publicUrl: string;
  apiKey: string;
  apiSecret: string;
}

/** Resolved limits applied to every plugin worker. */
export interface PluginWorkerConfig {
  startTimeoutMs: number;
  stopTimeoutMs: number;
  invokeTimeoutMs: number;
  pingIntervalMs: number;
  pingMaxMisses: number;
  maxOldGenerationSizeMb: number;
}

/** Typed, discoverable accessor over the validated environment config. */
@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get nodeEnv(): Env["NODE_ENV"] {
    return this.config.get("NODE_ENV", { infer: true });
  }

  get isProduction(): boolean {
    return this.nodeEnv === "production";
  }

  /** Pino level; resolved per-env in the schema (`info` in prod, `debug` otherwise). */
  get logLevel(): Env["LOG_LEVEL"] {
    return this.config.get("LOG_LEVEL", { infer: true });
  }

  get port(): number {
    return this.config.get("PORT", { infer: true });
  }

  get databaseUrl(): string {
    return this.config.get("DATABASE_URL", { infer: true });
  }

  /** HMAC secret for signed CSRF cookies. */
  get jwtAccessSecret(): string {
    return this.config.get("JWT_ACCESS_SECRET", { infer: true });
  }

  /** Key material for secret system settings. Unset when secrets cannot be stored. */
  get settingsEncryptionKey(): string | undefined {
    return this.config.get("SETTINGS_ENCRYPTION_KEY", { infer: true });
  }

  get corsOrigins(): string[] {
    return this.config.get("CORS_ORIGINS", { infer: true });
  }

  /** Bootstrap admin email. Unset when admin seeding is not configured. */
  get adminEmail(): string | undefined {
    return this.config.get("ADMIN_EMAIL", { infer: true });
  }

  /** Bootstrap admin password. Unset when admin seeding is not configured. */
  get adminPassword(): string | undefined {
    return this.config.get("ADMIN_PASSWORD", { infer: true });
  }

  get storageDriver(): Env["STORAGE_DRIVER"] {
    return this.config.get("STORAGE_DRIVER", { infer: true });
  }

  get storage(): StorageConfig {
    if (this.storageDriver === "fs") {
      return { driver: "fs", dir: this.storageDir };
    }
    const endpoint = this.config.get("STORAGE_ENDPOINT", { infer: true });
    const accessKeyId = this.config.get("STORAGE_ACCESS_KEY_ID", { infer: true });
    const secretAccessKey = this.config.get("STORAGE_SECRET_ACCESS_KEY", { infer: true });
    const bucket = this.config.get("STORAGE_BUCKET", { infer: true });
    // Guaranteed by env schema when STORAGE_DRIVER=s3.
    return {
      driver: "s3",
      endpoint: endpoint!,
      region: this.config.get("STORAGE_REGION", { infer: true }),
      accessKeyId: accessKeyId!,
      secretAccessKey: secretAccessKey!,
      bucket: bucket!,
      forcePathStyle: this.config.get("STORAGE_FORCE_PATH_STYLE", { infer: true }),
    };
  }

  /** Names only, because the result is logged and some of these values are secrets. */
  get setS3VariableNames(): string[] {
    return S3_CONNECTION_VARS.filter((name) => Boolean(this.config.get(name, { infer: true })));
  }

  /** Optional. When set, notification deliveries run through a BullMQ queue on this server. */
  get redisUrl(): string | undefined {
    return this.config.get("REDIS_URL", { infer: true });
  }

  get notificationSmsEnabled(): boolean {
    return this.config.get("NOTIFICATION_SMS_ENABLED", { infer: true });
  }

  get realtimeRedisEnabled(): boolean {
    return this.config.get("REALTIME_REDIS_ENABLED", { infer: true });
  }

  /** Redis URL for the Socket.IO adapter; schema already requires it when enabled. */
  get realtimeRedisUrl(): string {
    this.assertEnabled(this.realtimeRedisEnabled, "Realtime Redis adapter");
    const url = this.config.get("REDIS_URL", { infer: true });
    return url!;
  }

  get callsEnabled(): boolean {
    return Boolean(this.config.get("LIVEKIT_URL", { infer: true }));
  }

  get liveKit(): LiveKitConfig {
    this.assertEnabled(this.callsEnabled, "Voice calls");
    // Guaranteed by env schema: the LIVEKIT_* variables are set all together or not at all.
    return {
      url: this.config.get("LIVEKIT_URL", { infer: true })!,
      publicUrl: this.config.get("LIVEKIT_PUBLIC_URL", { infer: true })!,
      apiKey: this.config.get("LIVEKIT_API_KEY", { infer: true })!,
      apiSecret: this.config.get("LIVEKIT_API_SECRET", { infer: true })!,
    };
  }

  /**
   * Installed plugins are mutable data, so the default lives under the package's `data/` folder
   * and is resolved from the package root, never from the working directory.
   */
  get pluginsDir(): string {
    const override = this.config.get("PLUGINS_DIR", { infer: true });
    if (override) {
      return resolve(override);
    }
    return join(findPackageRoot(__dirname, "@abinest/api"), "data", "plugins");
  }

  /** The Docker image copies the panel build here; in development the directory does not exist. */
  get panelDir(): string {
    return join(findPackageRoot(__dirname, "@abinest/api"), "public");
  }

  private get storageDir(): string {
    const override = this.config.get("STORAGE_DIR", { infer: true });
    if (override) {
      return resolve(override);
    }
    return join(findPackageRoot(__dirname, "@abinest/api"), "data", "storage");
  }

  get pluginsWatch(): boolean {
    const explicit = this.config.get("PLUGINS_WATCH", { infer: true });
    if (explicit !== undefined) {
      return explicit === "true";
    }
    return this.nodeEnv === "development";
  }

  get pluginWorker(): PluginWorkerConfig {
    return {
      startTimeoutMs: this.config.get("PLUGIN_START_TIMEOUT_MS", { infer: true }),
      stopTimeoutMs: this.config.get("PLUGIN_STOP_TIMEOUT_MS", { infer: true }),
      invokeTimeoutMs: this.config.get("PLUGIN_INVOKE_TIMEOUT_MS", { infer: true }),
      pingIntervalMs: this.config.get("PLUGIN_PING_INTERVAL_MS", { infer: true }),
      pingMaxMisses: this.config.get("PLUGIN_PING_MAX_MISSES", { infer: true }),
      maxOldGenerationSizeMb: this.config.get("PLUGIN_WORKER_MAX_OLD_GEN_MB", { infer: true }),
    };
  }

  private assertEnabled(enabled: boolean, feature: string): void {
    if (!enabled) {
      throw new Error(`${feature} is disabled; do not access its config.`);
    }
  }
}
