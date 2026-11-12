import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { ErrorCode, type PluginInstallItem, type PluginInstallList } from "@app/contracts";
import { PLUGIN_ENTRY, PluginHost, pluginManifestSchema } from "@app/plugin-sdk-server";
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class PluginsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PluginsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(PluginHost) readonly host: PluginHost,
  ) {}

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

      if (!row.enabled) {
        continue;
      }
      await this.startIfPossible(pluginId, manifest.version, root);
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
      await this.startIfPossible(pluginId, version, root);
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

  private async startIfPossible(pluginId: string, version: string, root: string): Promise<void> {
    const entry = join(root, PLUGIN_ENTRY);
    try {
      await access(entry);
    } catch {
      this.logger.warn(`plugin ${pluginId} is enabled but ${PLUGIN_ENTRY} is missing`);
      return;
    }

    try {
      await this.host.start(pluginId, version, root);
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

  private async readManifest(root: string): Promise<{ id: string; version: string } | null> {
    try {
      const raw = await readFile(join(root, "plugin.json"), "utf8");
      const parsed = pluginManifestSchema.safeParse(JSON.parse(raw) as unknown);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
