import { mkdirSync, watch, type FSWatcher } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { parsePluginDefinition } from "./define-plugin.js";
import { PLUGIN_ENTRY } from "./manifest.js";
import { PluginRouteRegistry } from "./registry.js";
import {
  type PluginAppCtx,
  type PluginDefinition,
  type PluginLogger,
  type PluginRoute,
} from "./types.js";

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

export class PluginHost {
  private readonly loaded = new Map<string, LoadedPlugin>();
  private readonly running = new Set<string>();
  private readonly watches = new Map<string, PluginWatch>();
  readonly registry = new PluginRouteRegistry();

  constructor(private readonly logger: PluginLogger) {}

  isRunning(pluginId: string): boolean {
    return this.running.has(pluginId);
  }

  isWatching(pluginId: string): boolean {
    return this.watches.has(pluginId);
  }

  async start(pluginId: string, version: string, pluginRoot: string): Promise<void> {
    if (this.running.has(pluginId)) {
      return;
    }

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

    const ctx = this.createAppCtx(loaded);
    try {
      await loaded.definition.start(ctx);
      this.running.add(pluginId);
    } catch (error) {
      loaded.allowRegister = false;
      this.loaded.delete(pluginId);
      this.registry.removeAll(pluginId);
      throw error;
    }
  }

  async stop(pluginId: string): Promise<void> {
    const loaded = this.loaded.get(pluginId);
    if (loaded) {
      loaded.allowRegister = false;
    }
    this.running.delete(pluginId);
    this.registry.removeAll(pluginId);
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
    try {
      await this.start(current.pluginId, current.version, current.root);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${current.pluginId} start failed: ${message}`);
    }
  }

  private createAppCtx(loaded: LoadedPlugin): PluginAppCtx {
    const prefix = `[plugin:${loaded.pluginId}] `;
    return {
      pluginId: loaded.pluginId,
      version: loaded.version,
      log: {
        info: (message) => {
          this.logger.info(prefix + message);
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
          this.registry.register(loaded.pluginId, route);
        },
      },
    };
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
