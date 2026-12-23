import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { PLUGIN_ENTRY, pluginManifestSchema } from "@abinest/contracts";
import { declaredEngineRange } from "@abinest/contracts/plugin-engines";
import { type PluginDb } from "@abinest/plugin-sdk-server";
import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

import { PLUGIN_HOST_VERSIONS } from "./host-versions";
import { PluginChannelGateway } from "./plugin-channel-gateway";
import { PluginChannelRegistry } from "./plugin-channel-registry";
import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEmbedGateway } from "./plugin-embed-gateway";
import { describeEngineRejection, engineRejection } from "./plugin-engines";
import { PluginLookupGateway } from "./plugin-lookup-gateway";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRoomTypeRegistry } from "./plugin-room-type-registry";
import { PluginRouteRegistry } from "./plugin-route-registry";
import { pluginDatabaseUrl, pluginPostgresSchema } from "./plugin-schema";
import { PluginSupervisor } from "./plugin-supervisor";
import {
  type DiscoveredPlugin,
  type LaunchOptions,
  type PluginDdl,
  type PluginHostVersions,
} from "./plugins.types";
import { type HostFns, type PluginLogLevel } from "./worker/plugin-worker.protocol";

export const PLUGIN_DDL = Symbol("PLUGIN_DDL");

@Injectable()
export class PluginHost implements OnModuleDestroy {
  private readonly logger = new Logger(PluginHost.name);
  private readonly supervisors = new Map<string, PluginSupervisor>();
  private readonly warnedDeprecatedEngines = new Set<string>();
  private readonly warnedDeprecatedCalls = new Set<string>();

  constructor(
    private readonly routes: PluginRouteRegistry,
    private readonly commands: PluginCommandRegistry,
    private readonly roomTypes: PluginRoomTypeRegistry,
    private readonly channels: PluginChannelRegistry,
    private readonly messages: PluginMessageGateway,
    private readonly embeds: PluginEmbedGateway,
    private readonly channelGateway: PluginChannelGateway,
    private readonly lookups: PluginLookupGateway,
    private readonly config: AppConfigService,
    @Inject(PLUGIN_DDL) private readonly ddl: PluginDdl,
    @Inject(PLUGIN_HOST_VERSIONS) private readonly versions: PluginHostVersions,
  ) {}

  isRunning(pluginId: string): boolean {
    return this.supervisors.get(pluginId)?.isRunning() === true;
  }

  /**
   * Plugin folders under the plugins dir whose manifest is valid and whose id matches the folder.
   * Dot-folders (such as install staging) are never plugins; a plugin id cannot start with a dot.
   */
  async discover(): Promise<DiscoveredPlugin[]> {
    let entries: { name: string; isDirectory(): boolean }[];
    try {
      entries = await readdir(this.config.pluginsDir, { withFileTypes: true });
    } catch (error) {
      this.logger.warn(`plugins dir unreadable: ${errorMessage(error)}`);
      return [];
    }

    const found: DiscoveredPlugin[] = [];
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) {
        continue;
      }
      const plugin = await this.load(entry.name);
      if (!plugin) {
        continue;
      }
      if (plugin.manifest.id !== entry.name) {
        this.logger.warn(`skip plugin folders ${entry.name}: manifest id is ${plugin.manifest.id}`);
        continue;
      }
      found.push(plugin);
    }
    return found;
  }

  async find(pluginId: string): Promise<DiscoveredPlugin | null> {
    const plugin = await this.load(pluginId);
    return plugin?.manifest.id === pluginId ? plugin : null;
  }

  /**
   * Starts a discovered plugin and reports whether it is running. Never throws: unsatisfied
   * engines, a failed `beforeStart`, a missing entry, a failed schema creation, or a failed start
   * is logged and leaves the plugin not running. The engines and entry checks run before schema
   * creation so a plugin that cannot start never gets a schema created.
   */
  async launch(plugin: DiscoveredPlugin, options: LaunchOptions = {}): Promise<boolean> {
    const { pluginId, root, manifest } = plugin;
    if (this.isRunning(pluginId)) {
      return true;
    }

    this.warnOnDeprecatedEngines(plugin);

    if (!this.enginesSatisfied(plugin)) {
      return false;
    }

    if (options.beforeStart && !(await options.beforeStart())) {
      return false;
    }

    try {
      await access(join(root, PLUGIN_ENTRY));
    } catch {
      this.logger.warn(`plugin ${pluginId} is enabled but ${PLUGIN_ENTRY} is missing`);
      return false;
    }

    const schema = pluginPostgresSchema(pluginId);
    const hasStorage = manifest.storage === true;
    const migrate = hasStorage && options.migrate !== false;
    if (hasStorage) {
      try {
        // Prisma Client has no DDL API; the schema name is derived from a validated plugin id.
        await this.ddl(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      } catch (error) {
        this.logger.error(`plugin ${pluginId} migrate failed: ${errorMessage(error)}`);
        return false;
      }
    }

    try {
      await this.startSupervisor(pluginId, manifest.version, root, {
        schema,
        url: pluginDatabaseUrl(this.config.databaseUrl, schema),
        migrate,
      });
      return true;
    } catch (error) {
      this.logger.error(`plugin ${pluginId} start failed: ${errorMessage(error)}`);
      return false;
    }
  }

  private async startSupervisor(
    pluginId: string,
    version: string,
    root: string,
    db: PluginDb,
  ): Promise<void> {
    const supervisor: PluginSupervisor = new PluginSupervisor({
      data: {
        pluginId,
        version,
        root,
        entry: join(root, PLUGIN_ENTRY),
        db: { url: db.url, schema: db.schema, migrate: db.migrate },
      },
      config: this.config.pluginWorker,
      routes: this.routes,
      commands: this.commands,
      roomTypes: this.roomTypes,
      channels: this.channels,
      hostFns: this.createHostFns(pluginId),
      onExit: (reason, expected) => {
        if (this.supervisors.get(pluginId) === supervisor) {
          this.supervisors.delete(pluginId);
        }
        if (!expected) {
          this.logger.error(`plugin ${pluginId} worker is gone: ${reason.message}`);
        }
        void this.channelGateway.evict(pluginId).catch((error: unknown) => {
          this.logger.warn(`plugin ${pluginId} channel eviction failed: ${errorMessage(error)}`);
        });
      },
    });

    await supervisor.start();
    this.supervisors.set(pluginId, supervisor);
    this.logger.log(`Plugin [${pluginId}${version ? `@${version}` : ""}] started.`);
  }

  async stop(pluginId: string): Promise<void> {
    const supervisor = this.supervisors.get(pluginId);
    this.supervisors.delete(pluginId);
    this.routes.removeAll(pluginId);
    this.commands.removeAll(pluginId);
    this.roomTypes.clear(pluginId);
    this.channels.clear(pluginId);
    await supervisor?.stop();
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.supervisors.keys()].map((pluginId) => this.stop(pluginId)));
  }

  private warnOnDeprecatedEngines({ pluginId, manifest }: DiscoveredPlugin): void {
    if (
      declaredEngineRange(manifest.engines).field !== "core" ||
      this.warnedDeprecatedEngines.has(pluginId)
    ) {
      return;
    }
    this.warnedDeprecatedEngines.add(pluginId);
    this.logger.warn(
      `plugin ${pluginId} declares the deprecated engines.core and engines.sdk: replace them with engines.abinest`,
    );
  }

  private warnOnDeprecatedCall(pluginId: string, name: string, guidance: string): void {
    const call = `${pluginId}/${name}`;
    if (this.warnedDeprecatedCalls.has(call)) {
      return;
    }
    this.warnedDeprecatedCalls.add(call);
    this.logger.warn(`plugin ${pluginId} calls the deprecated ${name}: ${guidance}`);
  }

  private enginesSatisfied({ pluginId, manifest }: DiscoveredPlugin): boolean {
    const rejection = engineRejection(manifest.engines, this.versions);
    if (rejection) {
      this.logger.error(`plugin ${pluginId} not started: ${describeEngineRejection(rejection)}`);
    }
    return rejection === null;
  }

  private async load(folder: string): Promise<DiscoveredPlugin | null> {
    const root = join(this.config.pluginsDir, folder);
    try {
      const raw = await readFile(join(root, "plugin.json"), "utf8");
      const parsed = pluginManifestSchema.safeParse(JSON.parse(raw) as unknown);
      return parsed.success ? { pluginId: folder, root, manifest: parsed.data } : null;
    } catch {
      return null;
    }
  }

  private createHostFns(pluginId: string): HostFns {
    const prefix = `[plugin:${pluginId}] `;
    return {
      log: (level: PluginLogLevel, message: string) => {
        if (level === "warn") {
          this.logger.warn(prefix + message);
        } else if (level === "error") {
          this.logger.error(prefix + message);
        } else {
          this.logger.log(prefix + message);
        }
      },
      deprecatedCall: (name, guidance) => {
        this.warnOnDeprecatedCall(pluginId, name, guidance);
      },
      sendMessage: (input) => plainRejection(() => this.messages.sendMessage(pluginId, input)),
      createEmbed: (input) => plainRejection(() => this.embeds.create(pluginId, input)),
      publishChannel: (input) => plainRejection(() => this.channelGateway.publish(pluginId, input)),
      kickChannel: (input) => plainRejection(() => this.channelGateway.kick(pluginId, input)),
      closeChannel: (input) => plainRejection(() => this.channelGateway.close(pluginId, input)),
      lookupUsers: (ids) => plainRejection(() => this.lookups.lookupUsers(ids)),
      searchUsers: (query) => plainRejection(() => this.lookups.searchUsers(query)),
      getProject: (projectId) => plainRejection(() => this.lookups.getProject(projectId)),
      listProjectMembers: (projectId, page) =>
        plainRejection(() => this.lookups.listProjectMembers(projectId, page)),
      getRoom: (roomId) => plainRejection(() => this.lookups.getRoom(roomId)),
      listRoomParticipants: (roomId, page) =>
        plainRejection(() => this.lookups.listRoomParticipants(roomId, page)),
    };
  }
}

// Only a plain message crosses the boundary; rich exceptions may not be cloneable.
async function plainRejection<T>(run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new Error(errorMessage(error), { cause: error });
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
