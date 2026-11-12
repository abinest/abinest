import { randomBytes } from "node:crypto";
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { ErrorCode, type PluginInstallItem, type PluginInstallList } from "@app/contracts";
import { PLUGIN_ENTRY, pluginManifestSchema, type PluginManifest } from "@app/plugin-sdk-server";
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";

import { PluginHost } from "./plugin-host";
import { PluginMessageGateway } from "./plugin-message-gateway";
import {
  ensurePluginPostgresSchema,
  pluginDatabaseUrl,
  pluginPostgresSchema,
} from "./plugin-schema";

@Injectable()
export class PluginsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PluginsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    readonly host: PluginHost,
    private readonly messages: MessagesService,
    messageGateway: PluginMessageGateway,
  ) {
    messageGateway.configure((pluginId, input) =>
      this.messages.createForPlugin(pluginId, input.roomId, input.body),
    );
  }

  async onModuleInit(): Promise<void> {
    await this.reconcile();
  }

  onModuleDestroy(): void {
    this.host.closeWatchers();
  }

  async reconcile(): Promise<void> {
    const pluginsDir = this.config.pluginsDir;
    let entries: { name: string; isDirectory(): boolean }[];
    try {
      entries = await readdir(pluginsDir, { withFileTypes: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`plugins dir unreadable: ${message}`);
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }
      const pluginId = entry.name;
      const root = join(pluginsDir, pluginId);
      const manifest = await this.readManifest(root);
      if (!manifest) {
        continue;
      }
      if (manifest.id !== pluginId) {
        this.logger.warn(`skip plugin folder ${pluginId}: manifest id is ${manifest.id}`);
        continue;
      }

      const row = await this.prisma.pluginInstall.upsert({
        where: { pluginId },
        create: { pluginId, enabled: true },
        update: {},
      });

      const personaOk = await this.ensurePersona(pluginId, manifest, row.personaUserId);
      if (!personaOk) {
        continue;
      }
      if (!row.enabled) {
        continue;
      }
      await this.startIfPossible(pluginId, manifest.version, root, manifest.storage === true);
      this.watchIfDevelopment(pluginId, manifest.version, root);
    }
  }

  async list(): Promise<PluginInstallList> {
    const rows = await this.prisma.pluginInstall.findMany({ orderBy: { pluginId: "asc" } });
    const data = await Promise.all(rows.map((row) => this.toItem(row.pluginId, row.enabled)));
    return { data };
  }

  async setEnabled(pluginId: string, enabled: boolean): Promise<PluginInstallItem> {
    const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
    if (!row) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }

    if (row.enabled === enabled) {
      return this.toItem(pluginId, enabled);
    }

    await this.prisma.pluginInstall.update({
      where: { pluginId },
      data: { enabled },
    });

    if (enabled) {
      const root = join(this.config.pluginsDir, pluginId);
      const manifest = await this.readManifest(root);
      const version = manifest?.version ?? "0.0.0";
      if (manifest) {
        const current = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
        const personaOk = await this.ensurePersona(pluginId, manifest, current?.personaUserId);
        if (!personaOk) {
          return this.toItem(pluginId, enabled);
        }
      }
      await this.startIfPossible(pluginId, version, root, manifest?.storage === true);
      this.watchIfDevelopment(pluginId, version, root);
    } else {
      this.host.unwatchPlugin(pluginId);
      await this.host.stop(pluginId);
    }

    return this.toItem(pluginId, enabled);
  }

  private watchIfDevelopment(pluginId: string, version: string, root: string): void {
    if (this.config.nodeEnv !== "development") {
      return;
    }
    this.host.watchPlugin(pluginId, version, root);
  }

  private async startIfPossible(
    pluginId: string,
    version: string,
    root: string,
    storage: boolean,
  ): Promise<void> {
    const entry = join(root, PLUGIN_ENTRY);
    try {
      await access(entry);
    } catch {
      this.logger.warn(`plugin ${pluginId} is enabled but ${PLUGIN_ENTRY} is missing`);
      return;
    }

    const schema = pluginPostgresSchema(pluginId);
    const db = {
      schema,
      url: pluginDatabaseUrl(this.config.databaseUrl, schema),
      migrate: storage,
    };

    if (storage) {
      try {
        await ensurePluginPostgresSchema(this.prisma, schema);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`plugin ${pluginId} migrate failed: ${message}`);
        return;
      }
    }

    try {
      await this.host.start(pluginId, version, root, db);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} start failed: ${message}`);
    }
  }

  private async toItem(pluginId: string, enabled: boolean): Promise<PluginInstallItem> {
    const manifest = await this.readManifest(join(this.config.pluginsDir, pluginId));
    return {
      pluginId,
      enabled,
      running: this.host.isRunning(pluginId),
      version: manifest?.version ?? null,
    };
  }

  private async ensurePersona(
    pluginId: string,
    manifest: PluginManifest,
    personaUserId: string | null | undefined,
  ): Promise<boolean> {
    if (!manifest.persona) {
      return true;
    }

    try {
      if (personaUserId) {
        await this.prisma.user.update({
          where: { id: personaUserId },
          data: { name: manifest.persona.name },
        });
        return true;
      }

      const passwordHash = await argon2.hash(randomBytes(32).toString("hex"));
      const email = `${pluginId}@bot.example.com`.toLowerCase();
      await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            passwordHash,
            name: manifest.persona?.name ?? pluginId,
            role: "BOT",
            emailVerified: true,
          },
        });
        await tx.pluginInstall.update({
          where: { pluginId },
          data: { personaUserId: user.id },
        });
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} persona failed: ${message}`);
      return false;
    }
  }

  private async readManifest(root: string): Promise<PluginManifest | null> {
    try {
      const raw = await readFile(join(root, "plugin.json"), "utf8");
      const parsed = pluginManifestSchema.safeParse(JSON.parse(raw) as unknown);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
