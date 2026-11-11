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

interface LoadedPlugin {
  pluginId: string;
  version: string;
  definition: PluginDefinition;
  allowRegister: boolean;
}

export class PluginHost {
  private readonly loaded = new Map<string, LoadedPlugin>();
  private readonly running = new Set<string>();
  readonly registry = new PluginRouteRegistry();

  constructor(private readonly logger: PluginLogger) {}

  isRunning(pluginId: string): boolean {
    return this.running.has(pluginId);
  }

  async start(pluginId: string, version: string, pluginRoot: string): Promise<void> {
    if (this.running.has(pluginId)) {
      return;
    }

    let loaded = this.loaded.get(pluginId);
    if (!loaded) {
      const entry = `${pluginRoot.replace(/\/$/, "")}/${PLUGIN_ENTRY}`;
      const loadedModule: unknown = await import(pathToFileURL(entry).href);
      loaded = {
        pluginId,
        version,
        definition: parsePluginDefinition(defaultExport(loadedModule)),
        allowRegister: false,
      };
      this.loaded.set(pluginId, loaded);
    }

    loaded.allowRegister = true;
    const ctx = this.createAppCtx(loaded);
    try {
      await loaded.definition.start(ctx);
      this.running.add(pluginId);
    } catch (error) {
      loaded.allowRegister = false;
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
      return;
    }
    try {
      await loaded.definition.stop();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} stop failed: ${message}`);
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

function defaultExport(loadedModule: unknown): unknown {
  if (typeof loadedModule === "object" && loadedModule !== null && "default" in loadedModule) {
    return loadedModule.default;
  }
  return loadedModule;
}
