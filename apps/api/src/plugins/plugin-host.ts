import { join } from "node:path";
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

interface LoadedPlugin {
  pluginId: string;
  version: string;
  definition: PluginDefinition;
  allowRegister: boolean;
}

@Injectable()
export class PluginHost {
  private readonly logger = new Logger(PluginHost.name);
  private readonly loaded = new Map<string, LoadedPlugin>();
  private readonly running = new Set<string>();

  constructor(
    private readonly routes: PluginRouteRegistry,
    private readonly commands: PluginCommandRegistry,
    private readonly messages: PluginMessageGateway,
  ) {}

  isRunning(pluginId: string): boolean {
    return this.running.has(pluginId);
  }

  async start(pluginId: string, version: string, pluginRoot: string, db: PluginDb): Promise<void> {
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

function defaultExport(loadedModule: unknown): unknown {
  if (typeof loadedModule === "object" && loadedModule !== null && "default" in loadedModule) {
    return loadedModule.default;
  }
  return loadedModule;
}
