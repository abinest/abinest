import { join } from "node:path";

import { PLUGIN_ENTRY } from "@abinest/plugin-sdk-server";
import { Logger } from "@nestjs/common";

import { type DiscoveredPlugin } from "./plugin-host";

export const RELOAD_DEBOUNCE_MS = 300;

/** The slice of a chokidar watcher the plugin watcher needs. */
export interface FsWatcher {
  on(event: "add" | "change" | "unlink", listener: (path: string) => void): FsWatcher;
  close(): Promise<void>;
}

/** Starts watching exactly the given paths (no globs, no directory walk). */
export type WatchFn = (paths: string[]) => FsWatcher;

interface PluginState {
  timer?: NodeJS.Timeout;
  running: boolean;
  dirty: boolean;
}

/**
 * Turns file events of `dist/index.js` and `plugin.json` into one reload per plugin:
 * debounced, and serialized so a change during a reload yields exactly one more reload.
 */
export class PluginFileWatcher {
  private readonly logger = new Logger(PluginFileWatcher.name);
  private readonly states = new Map<string, PluginState>();
  private watcher?: FsWatcher;
  private closed = false;

  constructor(
    private readonly reload: (pluginId: string) => Promise<void>,
    private readonly watch: WatchFn,
    private readonly debounceMs = RELOAD_DEBOUNCE_MS,
  ) {}

  start(plugins: DiscoveredPlugin[]): void {
    const owners = new Map<string, string>();
    for (const { pluginId, root } of plugins) {
      owners.set(join(root, PLUGIN_ENTRY), pluginId);
      owners.set(join(root, "plugin.json"), pluginId);
    }
    if (owners.size === 0) {
      return;
    }

    const onEvent = (path: string) => {
      const pluginId = owners.get(path);
      if (pluginId) {
        this.schedule(pluginId);
      }
    };
    this.watcher = this.watch([...owners.keys()])
      .on("add", onEvent)
      .on("change", onEvent)
      .on("unlink", onEvent);
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const state of this.states.values()) {
      clearTimeout(state.timer);
    }
    // A reload in flight is left to finish; it is not restarted because `closed` blocks rescheduling.
    await this.watcher?.close();
  }

  private schedule(pluginId: string): void {
    if (this.closed) {
      return;
    }
    let state = this.states.get(pluginId);
    if (!state) {
      state = { running: false, dirty: false };
      this.states.set(pluginId, state);
    }
    if (state.running) {
      state.dirty = true;
      return;
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(() => void this.run(pluginId, state), this.debounceMs);
  }

  private async run(pluginId: string, state: PluginState): Promise<void> {
    state.timer = undefined;
    state.running = true;
    try {
      await this.reload(pluginId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} reload failed: ${message}`);
    } finally {
      state.running = false;
      if (state.dirty) {
        state.dirty = false;
        this.schedule(pluginId);
      }
    }
  }
}
