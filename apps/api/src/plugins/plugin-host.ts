import { mkdirSync, watch, type FSWatcher } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import {
  PLUGIN_ENTRY,
  parsePluginDefinition,
  type PluginAppCtx,
  type PluginCommand,
  type PluginDb,
  type PluginDefinition,
  type PluginRoute,
} from "@app/plugin-sdk-server";
import { Injectable, Logger } from "@nestjs/common";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRouteRegistry } from "./plugin-route-registry";

const WATCH_DEBOUNCE_MS = 50;

interface LoadedPlugin {
  pluginId: string;
  version: string;
  definition: PluginDefinition;
  allowRegister: boolean;
}

interface PluginWatch {
  pluginId: string;
  version: string;
  root: string;
  watcher: FSWatcher;
  timer: ReturnType<typeof setTimeout> | undefined;
  reloading: Promise<void>;
}

@Injectable()
export class PluginHost {
  private readonly logger = new Logger(PluginHost.name);
  private readonly loaded = new Map<string, LoadedPlugin>();
  private readonly running = new Set<string>();
  private readonly watches = new Map<string, PluginWatch>();
  private readonly dbByPlugin = new Map<string, PluginDb>();

  constructor(
    private readonly routes: PluginRouteRegistry,
    private readonly commands: PluginCommandRegistry,
    private readonly messages: PluginMessageGateway,
  ) {}

  isRunning(pluginId: string): boolean {
    return this.running.has(pluginId);
  }

  isWatching(pluginId: string): boolean {
    return this.watches.has(pluginId);
  }

  async start(pluginId: string, version: string, pluginRoot: string, db: PluginDb): Promise<void> {
    if (this.running.has(pluginId)) {
      return;
    }

    this.dbByPlugin.set(pluginId, db);
    this.loaded.delete(pluginId);
    const root = pluginRoot.replace(/\/$/, "");
    const entry = join(root, PLUGIN_ENTRY);
    const loadedModule: unknown = await import(`${pathToFileURL(entry).href}?t=${Date.now()}`);
    const loaded: LoadedPlugin = {
      pluginId,
      version,
      definition: parsePluginDefinition(defaultExport(loadedModule)),
      allowRegister: true,
    };
    this.loaded.set(pluginId, loaded);

    const ctx = this.createAppCtx(loaded, db, root);
    try {
      await loaded.definition.start(ctx);
      this.running.add(pluginId);
      this.logger.log(`Plugin [${pluginId}${version ? `@${version}` : ""}] started.`);
    } catch (error) {
      loaded.allowRegister = false;
      this.loaded.delete(pluginId);
      this.clearRegistrations(pluginId);
      throw error;
    }
  }

  async stop(pluginId: string): Promise<void> {
    const loaded = this.loaded.get(pluginId);
    if (loaded) {
      loaded.allowRegister = false;
    }
    this.running.delete(pluginId);
    this.clearRegistrations(pluginId);
    if (!loaded?.definition.stop) {
      this.loaded.delete(pluginId);
      return;
    }
    try {
      await loaded.definition.stop();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} stop failed: ${message}`);
    }
    this.loaded.delete(pluginId);
  }

  watchPlugin(pluginId: string, version: string, pluginRoot: string): void {
    this.unwatchPlugin(pluginId);
    const root = pluginRoot.replace(/\/$/, "");
    const distDir = dirname(join(root, PLUGIN_ENTRY));
    mkdirSync(distDir, { recursive: true });
    const current: PluginWatch = {
      pluginId,
      version,
      root,
      watcher: watch(distDir, (_event, filename) => {
        if (!isPluginEntryChange(filename)) {
          return;
        }
        this.scheduleReload(pluginId);
      }),
      timer: undefined,
      reloading: Promise.resolve(),
    };
    this.watches.set(pluginId, current);
  }

  unwatchPlugin(pluginId: string): void {
    const current = this.watches.get(pluginId);
    if (!current) {
      return;
    }
    if (current.timer !== undefined) {
      clearTimeout(current.timer);
    }
    current.watcher.close();
    this.watches.delete(pluginId);
  }

  closeWatchers(): void {
    for (const pluginId of [...this.watches.keys()]) {
      this.unwatchPlugin(pluginId);
    }
  }

  private scheduleReload(pluginId: string): void {
    const current = this.watches.get(pluginId);
    if (!current) {
      return;
    }
    if (current.timer !== undefined) {
      clearTimeout(current.timer);
    }
    current.timer = setTimeout(() => {
      current.timer = undefined;
      current.reloading = current.reloading.then(() => this.reloadWatched(current));
      void current.reloading;
    }, WATCH_DEBOUNCE_MS);
  }

  private async reloadWatched(current: PluginWatch): Promise<void> {
    if (!this.watches.has(current.pluginId)) {
      return;
    }
    await this.stop(current.pluginId);
    const db = this.dbByPlugin.get(current.pluginId);
    if (!db) {
      return;
    }
    try {
      await this.start(current.pluginId, current.version, current.root, {
        ...db,
        migrate: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${current.pluginId} start failed: ${message}`);
    }
  }

  private createAppCtx(loaded: LoadedPlugin, db: PluginDb, root: string): PluginAppCtx {
    const prefix = `[plugin:${loaded.pluginId}] `;
    return {
      pluginId: loaded.pluginId,
      version: loaded.version,
      root,
      db,
      log: {
        info: (message) => {
          this.logger.log(prefix + message);
        },
        warn: (message) => {
          this.logger.warn(prefix + message);
        },
        error: (message) => {
          this.logger.error(prefix + message);
        },
      },
      routes: {
        register: (route: PluginRoute) => {
          if (!loaded.allowRegister) {
            throw new Error("plugin is stopped");
          }
          this.routes.register(loaded.pluginId, route);
        },
      },
      commands: {
        register: (command: PluginCommand) => {
          if (!loaded.allowRegister) {
            throw new Error("plugin is stopped");
          }
          this.commands.register(loaded.pluginId, command);
        },
      },
      messages: {
        send: (input: { roomId: string; body: string }) => {
          return this.messages.sendMessage(loaded.pluginId, input);
        },
      },
    };
  }

  private clearRegistrations(pluginId: string): void {
    this.routes.removeAll(pluginId);
    this.commands.removeAll(pluginId);
  }
}

function isPluginEntryChange(filename: string | Buffer | null): boolean {
  if (filename == null) {
    return false;
  }
  const name = (typeof filename === "string" ? filename : filename.toString()).replace(/\\/g, "/");
  return name === "index.js" || name === PLUGIN_ENTRY || name.endsWith(`/${PLUGIN_ENTRY}`);
}

function defaultExport(loadedModule: unknown): unknown {
  if (typeof loadedModule === "object" && loadedModule !== null && "default" in loadedModule) {
    return loadedModule.default;
  }
  return loadedModule;
}
