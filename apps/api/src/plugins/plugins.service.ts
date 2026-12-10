import { randomBytes } from "node:crypto";
import { lstat, mkdir, rename, rm, stat } from "node:fs/promises";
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
import { PluginInstallSource, UserRole } from "../generated/prisma/enums";
import { MessagesService } from "../messages/messages.service";
import { PluginEmbedsService } from "../plugin-embeds/plugin-embeds.service";
import { PluginLookupsService } from "../plugin-lookups/plugin-lookups.service";
import { PluginRoomEventsService } from "../plugin-room-events/plugin-room-events.service";
import { PrismaService } from "../prisma/prisma.service";

import { PLUGIN_HOST_VERSIONS } from "./host-versions";
import { PluginEmbedGateway } from "./plugin-embed-gateway";
import { PluginHost } from "./plugin-host";
import { PluginInstaller } from "./plugin-installer";
import { PluginLookupGateway } from "./plugin-lookup-gateway";
import { PluginMessageGateway } from "./plugin-message-gateway";
import {
  buildCatalog,
  compareVersions,
  selectRelease,
  toRegistryEntry,
} from "./plugin-registry.catalog";
import { PluginRegistryClient } from "./plugin-registry.client";
import { PluginRoomEventGateway } from "./plugin-room-event-gateway";
import { pluginPostgresSchema } from "./plugin-schema";
import { pluginBackupPath, pluginStagingRoot, preparePluginsDir } from "./plugins-directory";
import { type Catalog, type GetIndexOptions, type PluginHostVersions } from "./plugins.types";

/**
 * Plugin install rows, persona users, registry installs and the admin list. Loading and running
 * live in `PluginHost`; downloading and unpacking in `PluginInstaller`.
 */
@Injectable()
export class PluginsService implements OnModuleInit {
  private readonly logger = new Logger(PluginsService.name);
  /** Ids with a lifecycle operation in flight in this process; runtime changes assume a single replica. */
  private readonly busy = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    readonly host: PluginHost,
    private readonly messages: MessagesService,
    messageGateway: PluginMessageGateway,
    embeds: PluginEmbedsService,
    embedGateway: PluginEmbedGateway,
    roomEvents: PluginRoomEventsService,
    roomEventGateway: PluginRoomEventGateway,
    lookups: PluginLookupsService,
    lookupGateway: PluginLookupGateway,
    private readonly config: AppConfigService,
    private readonly registry: PluginRegistryClient,
    private readonly installer: PluginInstaller,
    @Inject(PLUGIN_HOST_VERSIONS) private readonly versions: PluginHostVersions,
  ) {
    messageGateway.configure((pluginId, input) =>
      this.messages.createForPlugin(pluginId, input.roomId, input.body),
    );
    embedGateway.configure({
      create: (pluginId, input) => embeds.create(pluginId, input),
      publish: (pluginId, kind, ref, data) => embeds.publish(pluginId, kind, ref, data),
    });
    roomEventGateway.configure((pluginId, input) => roomEvents.publish(pluginId, input));
    lookupGateway.configure(lookups);
  }

  async onModuleInit(): Promise<void> {
    await preparePluginsDir(this.config.pluginsDir);

    for (const plugin of await this.host.discover()) {
      const row = await this.prisma.pluginInstall.upsert({
        where: { pluginId: plugin.pluginId },
        create: { pluginId: plugin.pluginId, enabled: true, source: PluginInstallSource.LOCAL },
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
    const rowById = new Map(rows.map((row) => [row.pluginId, row]));
    const ids = [...new Set([...rowById.keys(), ...(catalog?.keys() ?? [])])].sort();
    const data = await Promise.all(
      ids.map(async (pluginId) => {
        const row = rowById.get(pluginId);
        return {
          pluginId,
          install: row ? await this.installState(pluginId, row) : null,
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
    return this.withLock(pluginId, ErrorCode.PLUGIN_ALREADY_INSTALLED, () =>
      this.installLocked(pluginId, version),
    );
  }

  private async installLocked(
    pluginId: string,
    version: string | undefined,
  ): Promise<PluginListItem> {
    const pluginsDir = this.config.pluginsDir;
    if (await pathExists(join(pluginsDir, pluginId))) {
      throw new AppException(ErrorCode.PLUGIN_ALREADY_INSTALLED);
    }

    const { entry, release } = await this.selectForInstall(pluginId, version);
    await this.installer.install(pluginId, release, pluginsDir);

    const row = await this.prisma.pluginInstall.upsert({
      where: { pluginId },
      create: { pluginId, enabled: true, source: PluginInstallSource.REGISTRY },
      // An explicit install asks for the plugin to run, even over an earlier disabled row.
      update: { enabled: true, source: PluginInstallSource.REGISTRY },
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
      install: await this.installState(pluginId, row),
      registry: toRegistryEntry(entry),
    };
  }

  /**
   * Moves a registry-installed plugin to the registry's latest release. The new release is
   * verified into staging while the old version keeps running; only then is the folder swapped.
   * A failed swap or launch puts the old folder back and leaves the plugin stopped: migrations
   * may have run, so the old code is not started against a possibly newer schema.
   */
  async update(pluginId: string): Promise<PluginListItem> {
    return this.withLock(pluginId, ErrorCode.PLUGIN_BUSY, () => this.updateLocked(pluginId));
  }

  private async updateLocked(pluginId: string): Promise<PluginListItem> {
    const row = await this.requireManaged(pluginId, { folderRequired: true });
    const pluginsDir = this.config.pluginsDir;

    const catalog = await this.loadCatalog({ fresh: true });
    if (!catalog) {
      throw new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE);
    }
    const entry = catalog.get(pluginId);
    const selection = selectRelease(entry, undefined);
    if (!entry || selection.kind !== "selected") {
      throw new AppException(ErrorCode.PLUGIN_NOT_IN_REGISTRY);
    }
    const { release } = selection;

    const current = await this.host.find(pluginId);
    if (current && compareVersions(current.manifest.version, release.version) >= 0) {
      throw new AppException(ErrorCode.PLUGIN_UP_TO_DATE);
    }

    const staged = await this.installer.stage(pluginId, release, pluginsDir);
    const target = join(pluginsDir, pluginId);
    const backup = pluginBackupPath(pluginsDir, pluginId);
    try {
      await rm(backup, { recursive: true, force: true });
      await this.host.stop(pluginId);
      await rename(target, backup);
      await rename(staged, target);

      if (row.enabled) {
        const plugin = await this.host.find(pluginId);
        const launched =
          plugin !== null &&
          (await this.host.launch(plugin, {
            beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
          }));
        if (!launched) {
          throw new Error(`plugin ${pluginId}@${release.version} did not start`);
        }
      }
    } catch (error) {
      await this.restoreBackup(pluginId, target, backup);
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} update to ${release.version} failed: ${message}`);
      throw new AppException(ErrorCode.PLUGIN_UPDATE_FAILED, { cause: error });
    } finally {
      // After a successful swap the staging path no longer exists, so this is a no-op.
      await rm(staged, { recursive: true, force: true });
    }

    await rm(backup, { recursive: true, force: true });
    this.logger.log(`Plugin [${pluginId}@${release.version}] updated.`);
    return {
      pluginId,
      install: await this.installState(pluginId, row),
      registry: toRegistryEntry(entry),
    };
  }

  /** Puts the previous folder back and leaves the plugin stopped. Never throws. */
  private async restoreBackup(pluginId: string, target: string, backup: string): Promise<void> {
    try {
      await this.host.stop(pluginId);
      if (await pathExists(backup)) {
        await rm(target, { recursive: true, force: true });
        await rename(backup, target);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} restore after failed update failed: ${message}`);
    }
  }

  /**
   * Update and uninstall act only on registry installs whose folder is a real directory, so a
   * developer's symlinked checkout or a hand-placed plugin is never changed or deleted.
   */
  private async requireManaged(pluginId: string, options: { folderRequired: boolean }) {
    const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
    if (!row) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }
    if (row.source !== PluginInstallSource.REGISTRY) {
      throw new AppException(ErrorCode.PLUGIN_NOT_MANAGED);
    }
    const folder = await lstat(join(this.config.pluginsDir, pluginId)).catch(() => null);
    if (folder?.isSymbolicLink()) {
      throw new AppException(ErrorCode.PLUGIN_NOT_MANAGED);
    }
    if (!folder && options.folderRequired) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }
    return row;
  }

  /**
   * Stops a registry-installed plugin and removes its folder and install row. With `purgeData` it
   * also drops the plugin's Postgres schema. The persona user, its messages and its files are
   * never deleted: removing messages would cascade to other users' replies. The folder is moved
   * aside first so a failed row delete can put the plugin back as it was.
   */
  async uninstall(pluginId: string, { purgeData }: { purgeData: boolean }): Promise<void> {
    return this.withLock(pluginId, ErrorCode.PLUGIN_BUSY, () =>
      this.uninstallLocked(pluginId, purgeData),
    );
  }

  private async uninstallLocked(pluginId: string, purgeData: boolean): Promise<void> {
    await this.requireManaged(pluginId, { folderRequired: false });
    const pluginsDir = this.config.pluginsDir;
    const target = join(pluginsDir, pluginId);
    const removed = join(pluginStagingRoot(pluginsDir), `${pluginId}-removed`);

    await this.host.stop(pluginId);
    const moved = await pathExists(target);
    if (moved) {
      await mkdir(pluginStagingRoot(pluginsDir), { recursive: true });
      await rm(removed, { recursive: true, force: true });
      await rename(target, removed);
    }

    try {
      await this.prisma.pluginInstall.delete({ where: { pluginId } });
    } catch (error) {
      if (moved) {
        await rename(removed, target).catch((restoreError: unknown) => {
          const message =
            restoreError instanceof Error ? restoreError.message : String(restoreError);
          this.logger.error(`plugin ${pluginId} folder restore failed: ${message}`);
        });
      }
      throw error;
    }

    await rm(removed, { recursive: true, force: true });
    if (purgeData) {
      // Prisma Client has no DDL API, so dropping the plugin's schema is the one raw statement.
      // The identifier comes from the validated schema helper, never from request input.
      await this.prisma.$executeRawUnsafe(
        `DROP SCHEMA IF EXISTS "${pluginPostgresSchema(pluginId)}" CASCADE`,
      );
    }
    this.logger.log(`Plugin [${pluginId}] uninstalled${purgeData ? " with its database" : ""}.`);
  }

  async setEnabled(pluginId: string, enabled: boolean): Promise<PluginListItem> {
    return this.withLock(pluginId, ErrorCode.PLUGIN_BUSY, () =>
      this.setEnabledLocked(pluginId, enabled),
    );
  }

  private async setEnabledLocked(pluginId: string, enabled: boolean): Promise<PluginListItem> {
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
      install: await this.installState(pluginId, { enabled, source: row.source }),
      registry: registryOf(await this.loadCatalog(), pluginId),
    };
  }

  /**
   * Stop-then-start of one enabled plugin from the files on disk. Never throws: a failed find,
   * persona or launch leaves the plugin not running and `enabled` untouched.
   */
  async reload(pluginId: string): Promise<void> {
    // A lifecycle operation starts the plugin itself from its final files.
    if (this.busy.has(pluginId)) {
      return;
    }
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

  /**
   * Runs `fn` while holding the per-plugin lock. `onBusy` is the error for a caller that finds it
   * held: install keeps its historical `PLUGIN_ALREADY_INSTALLED`, other operations use `PLUGIN_BUSY`.
   */
  private async withLock<T>(pluginId: string, onBusy: ErrorCode, fn: () => Promise<T>): Promise<T> {
    if (this.busy.has(pluginId)) {
      throw new AppException(onBusy);
    }
    this.busy.add(pluginId);
    try {
      return await fn();
    } finally {
      this.busy.delete(pluginId);
    }
  }

  private async installState(
    pluginId: string,
    row: { enabled: boolean; source: PluginInstallSource },
  ): Promise<PluginInstallState> {
    const plugin = await this.host.find(pluginId);
    return {
      enabled: row.enabled,
      source: row.source,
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

      // A data-keeping uninstall leaves the bot user behind; its unique email forbids a second one.
      const email = `${pluginId}@bot.example.com`.toLowerCase();
      const kept = await this.prisma.user.findUnique({ where: { email } });
      if (kept?.role === UserRole.BOT) {
        await this.prisma.$transaction(async (tx) => {
          await tx.user.update({ where: { id: kept.id }, data: { name: manifest.persona?.name } });
          await tx.pluginInstall.update({
            where: { pluginId },
            data: { personaUserId: kept.id },
          });
        });
        return true;
      }

      const passwordHash = await argon2.hash(randomBytes(32).toString("hex"));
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
