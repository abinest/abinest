import { randomBytes } from "node:crypto";
import { stat } from "node:fs/promises";
import { join } from "node:path";

import {
  ErrorCode,
  type InstallPluginInput,
  type PluginInstallState,
  type PluginList,
  type PluginListItem,
  type PluginManifest,
} from "@abinest/contracts";
import { Inject, Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { UserRole } from "../generated/prisma/enums";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";

import { PLUGIN_HOST_VERSIONS, type PluginHostVersions } from "./host-versions";
import { PluginHost } from "./plugin-host";
import { PluginInstaller } from "./plugin-installer";
import { PluginMessageGateway } from "./plugin-message-gateway";
import {
  buildCatalog,
  type CatalogEntry,
  selectRelease,
  toRegistryEntry,
} from "./plugin-registry.catalog";
import { PluginRegistryClient, type GetIndexOptions } from "./plugin-registry.client";
import { preparePluginsDir } from "./plugins-directory";

type Catalog = Map<string, CatalogEntry>;

/**
 * Plugin install rows, persona users, registry installs and the admin list. Loading and running
 * live in `PluginHost`; downloading and unpacking in `PluginInstaller`.
 */
@Injectable()
export class PluginsService implements OnModuleInit {
  private readonly logger = new Logger(PluginsService.name);
  /** Ids with an install in flight in this process; runtime installs assume a single replica. */
  private readonly installing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    readonly host: PluginHost,
    private readonly messages: MessagesService,
    messageGateway: PluginMessageGateway,
    private readonly config: AppConfigService,
    private readonly registry: PluginRegistryClient,
    private readonly installer: PluginInstaller,
    @Inject(PLUGIN_HOST_VERSIONS) private readonly versions: PluginHostVersions,
  ) {
    messageGateway.configure((pluginId, input) =>
      this.messages.createForPlugin(pluginId, input.roomId, input.body),
    );
  }

  async onModuleInit(): Promise<void> {
    await preparePluginsDir(this.config.pluginsDir);

    for (const plugin of await this.host.discover()) {
      const row = await this.prisma.pluginInstall.upsert({
        where: { pluginId: plugin.pluginId },
        create: { pluginId: plugin.pluginId, enabled: true },
        update: {},
      });

      if (row.enabled) {
        await this.host.launch(plugin, {
          beforeStart: () =>
            this.ensurePersona(plugin.pluginId, plugin.manifest, row.personaUserId),
        });
      }
    }
  }

  /** Installed plugins joined with the registry; an unreadable registry never hides installs. */
  async list(): Promise<PluginList> {
    const [rows, catalog] = await Promise.all([
      this.prisma.pluginInstall.findMany({ orderBy: { pluginId: "asc" } }),
      this.loadCatalog(),
    ]);
    const enabledById = new Map(rows.map((row) => [row.pluginId, row.enabled]));
    const ids = [...new Set([...enabledById.keys(), ...(catalog?.keys() ?? [])])].sort();
    const data = await Promise.all(
      ids.map(async (pluginId) => {
        const enabled = enabledById.get(pluginId);
        return {
          pluginId,
          install: enabled === undefined ? null : await this.installState(pluginId, enabled),
          registry: registryOf(catalog, pluginId),
        };
      }),
    );
    return { registry: { available: catalog !== null }, data };
  }

  /**
   * Installs a registry release into the plugins directory, enables it and launches it. A failed
   * launch keeps the files and the row and reports `running` false, like a failed enable.
   */
  async install({ pluginId, version }: InstallPluginInput): Promise<PluginListItem> {
    if (this.installing.has(pluginId)) {
      throw new AppException(ErrorCode.PLUGIN_ALREADY_INSTALLED);
    }
    this.installing.add(pluginId);
    try {
      const pluginsDir = this.config.pluginsDir;
      if (await pathExists(join(pluginsDir, pluginId))) {
        throw new AppException(ErrorCode.PLUGIN_ALREADY_INSTALLED);
      }

      const { entry, release } = await this.selectForInstall(pluginId, version);
      await this.installer.install(pluginId, release, pluginsDir);

      const row = await this.prisma.pluginInstall.upsert({
        where: { pluginId },
        create: { pluginId, enabled: true },
        // An explicit install asks for the plugin to run, even over an earlier disabled row.
        update: { enabled: true },
      });
      const plugin = await this.host.find(pluginId);
      if (plugin) {
        await this.host.launch(plugin, {
          beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
        });
      } else {
        this.logger.warn(`plugin ${pluginId} installed but its manifest is unreadable`);
      }
      this.logger.log(`Plugin [${pluginId}@${release.version}] installed.`);

      return {
        pluginId,
        install: await this.installState(pluginId, true),
        registry: toRegistryEntry(entry),
      };
    } finally {
      this.installing.delete(pluginId);
    }
  }

  async setEnabled(pluginId: string, enabled: boolean): Promise<PluginListItem> {
    const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
    if (!row) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }

    if (row.enabled !== enabled) {
      await this.prisma.pluginInstall.update({ where: { pluginId }, data: { enabled } });

      if (!enabled) {
        await this.host.stop(pluginId);
      } else {
        const plugin = await this.host.find(pluginId);
        if (plugin) {
          await this.host.launch(plugin, {
            beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
          });
        }
      }
    }

    return {
      pluginId,
      install: await this.installState(pluginId, enabled),
      registry: registryOf(await this.loadCatalog(), pluginId),
    };
  }

  /**
   * Stop-then-start of one enabled plugin from the files on disk. Never throws: a failed find,
   * persona or launch leaves the plugin not running and `enabled` untouched.
   */
  async reload(pluginId: string): Promise<void> {
    try {
      const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
      if (!row?.enabled) {
        return;
      }

      await this.host.stop(pluginId);
      const plugin = await this.host.find(pluginId);
      if (!plugin) {
        this.logger.warn(`plugin ${pluginId} reload skipped: manifest unreadable`);
        return;
      }
      const launched = await this.host.launch(plugin, {
        migrate: false,
        beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
      });
      if (launched) {
        this.logger.log(`Plugin [${pluginId}] reloaded.`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} reload failed: ${message}`);
    }
  }

  private async installState(pluginId: string, enabled: boolean): Promise<PluginInstallState> {
    const plugin = await this.host.find(pluginId);
    return {
      enabled,
      running: this.host.isRunning(pluginId),
      version: plugin?.manifest.version ?? null,
    };
  }

  /** Null when no registry index can be read; any other failure propagates. */
  private async loadCatalog(options?: GetIndexOptions): Promise<Catalog | null> {
    try {
      return buildCatalog(await this.registry.getIndex(options), this.versions);
    } catch (error) {
      if (error instanceof AppException && error.code === ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE) {
        return null;
      }
      throw error;
    }
  }

  /** Retries once against a fresh index so a just-published release need not wait for the TTL. */
  private async selectForInstall(pluginId: string, version: string | undefined) {
    for (const fresh of [false, true]) {
      const catalog = await this.loadCatalog({ fresh });
      if (!catalog) {
        throw new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE);
      }
      const entry = catalog.get(pluginId);
      const selection = selectRelease(entry, version);
      if (entry && selection.kind === "selected") {
        return { entry, release: selection.release };
      }
    }
    throw new AppException(ErrorCode.PLUGIN_NOT_IN_REGISTRY);
  }

  private async ensurePersona(
    pluginId: string,
    manifest: PluginManifest,
    personaUserId: string | null,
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
            role: UserRole.BOT,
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
}

function registryOf(catalog: Catalog | null, pluginId: string): PluginListItem["registry"] {
  const entry = catalog?.get(pluginId);
  return entry ? toRegistryEntry(entry) : null;
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
