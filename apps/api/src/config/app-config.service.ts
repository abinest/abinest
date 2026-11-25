import { join, resolve } from "node:path";

import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { findPackageRoot } from "../plugins/host-versions";

import { type Env } from "./env.schema";

/** Resolved, typed storage configuration for the S3-compatible backend. */
export interface StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  forcePathStyle: boolean;
  publicUrl?: string;
  presignExpiresSeconds: number;
}

/** Resolved SMTP mail configuration. */
export interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  from: string;
  appName: string;
}

/** Resolved notification queue + channel flags. */
export interface NotificationConfig {
  enabled: boolean;
  queueName: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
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

/** Resolved plugin registry source. */
export interface PluginRegistryConfig {
  repository: string;
  token?: string;
  cacheTtlSeconds: number;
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

  get sessionTtlDays(): number {
    return this.config.get("SESSION_TTL_DAYS", { infer: true });
  }

  get sessionIdleHours(): number {
    return this.config.get("SESSION_IDLE_HOURS", { infer: true });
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

  get storageEnabled(): boolean {
    return this.config.get("STORAGE_ENABLED", { infer: true });
  }

  get storage(): StorageConfig {
    this.assertEnabled(this.storageEnabled, "Storage");
    const endpoint = this.config.get("STORAGE_ENDPOINT", { infer: true });
    const accessKeyId = this.config.get("STORAGE_ACCESS_KEY_ID", { infer: true });
    const secretAccessKey = this.config.get("STORAGE_SECRET_ACCESS_KEY", { infer: true });
    const bucket = this.config.get("STORAGE_BUCKET", { infer: true });
    // Guaranteed by env schema when STORAGE_ENABLED=true.
    return {
      endpoint: endpoint!,
      region: this.config.get("STORAGE_REGION", { infer: true }),
      accessKeyId: accessKeyId!,
      secretAccessKey: secretAccessKey!,
      bucket: bucket!,
      forcePathStyle: this.config.get("STORAGE_FORCE_PATH_STYLE", { infer: true }),
      publicUrl: this.config.get("STORAGE_PUBLIC_URL", { infer: true }),
      presignExpiresSeconds: this.config.get("STORAGE_PRESIGN_EXPIRES_SECONDS", { infer: true }),
    };
  }

  get notificationEnabled(): boolean {
    return this.config.get("NOTIFICATION_ENABLED", { infer: true });
  }

  get redisUrl(): string {
    this.assertEnabled(this.notificationEnabled, "Redis (notifications)");
    const url = this.config.get("REDIS_URL", { infer: true });
    return url!;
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

  get mailEnabled(): boolean {
    return this.config.get("MAIL_ENABLED", { infer: true });
  }

  get mail(): MailConfig {
    this.assertEnabled(this.mailEnabled, "Mail");
    const host = this.config.get("MAIL_HOST", { infer: true });
    return {
      host: host!,
      port: this.config.get("MAIL_PORT", { infer: true }),
      secure: this.config.get("MAIL_SECURE", { infer: true }),
      user: this.config.get("MAIL_USER", { infer: true }),
      password: this.config.get("MAIL_PASSWORD", { infer: true }),
      from: this.config.get("MAIL_FROM", { infer: true }),
      appName: this.config.get("MAIL_APP_NAME", { infer: true }),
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

  get pluginRegistry(): PluginRegistryConfig {
    return {
      repository: this.config.get("PLUGIN_REGISTRY_REPO", { infer: true }),
      token: this.config.get("PLUGIN_REGISTRY_TOKEN", { infer: true }),
      cacheTtlSeconds: this.config.get("PLUGIN_REGISTRY_CACHE_TTL_SECONDS", { infer: true }),
    };
  }

  get updateCheckEnabled(): boolean {
    return this.config.get("UPDATE_CHECK_ENABLED", { infer: true });
  }

  get notification(): NotificationConfig {
    this.assertEnabled(this.notificationEnabled, "Notifications");
    return {
      enabled: true,
      queueName: this.config.get("NOTIFICATION_QUEUE_NAME", { infer: true }),
      emailEnabled: this.config.get("NOTIFICATION_EMAIL_ENABLED", { infer: true }),
      smsEnabled: this.config.get("NOTIFICATION_SMS_ENABLED", { infer: true }),
    };
  }

  private assertEnabled(enabled: boolean, feature: string): void {
    if (!enabled) {
      throw new Error(`${feature} is disabled; do not access its config.`);
    }
  }
}
