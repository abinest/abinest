import { parsePanelPluginDefinition } from "@abinest/plugin-sdk-panel";
import { ref } from "vue";

import type { SetupRegistrations, SlotRegistry } from "./panel-plugin-registry";
import type { PluginUiEntry } from "@abinest/contracts";
import type { PanelPluginCtx, PluginApi } from "@abinest/plugin-sdk-panel";

export const SETUP_TIMEOUT_MS = 10_000;

export interface PanelPluginLoaderDeps {
  list(): Promise<PluginUiEntry[]>;
  /** Exposes the shared Vue and Naive UI on `window.__ABINEST__`; runs once, only when entries exist. */
  prepareHost(): Promise<void>;
  attachStyle(url: string): Promise<void>;
  importScript(url: string): Promise<unknown>;
  createApi(pluginId: string): PluginApi;
  registry: SlotRegistry;
  createRegistrations(pluginId: string): SetupRegistrations;
  log(message: string, error?: unknown): void;
  setupTimeoutMs?: number;
}

function withTimeout(work: Promise<void>, ms: number, label: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} did not settle within ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

// Placeholders until the registry buffers these registrations (tasks 6.1 to 6.3).
function notAvailable(what: string): () => never {
  return () => {
    throw new Error(`${what} is not available yet`);
  };
}

const PLACEHOLDER_REGISTRATIONS = {
  composer: { registerAction: notAvailable("composer.registerAction") },
  embeds: { registerRenderer: notAvailable("embeds.registerRenderer") },
  i18n: { register: notAvailable("i18n.register") },
};

async function loadEntry(entry: PluginUiEntry, deps: PanelPluginLoaderDeps): Promise<void> {
  if (entry.style) {
    await deps.attachStyle(entry.style);
  }
  const mod = (await deps.importScript(entry.script)) as { default?: unknown };
  const definition = parsePanelPluginDefinition(mod.default);

  const api = deps.createApi(entry.pluginId);
  const registrations = deps.createRegistrations(entry.pluginId);
  const ctx: PanelPluginCtx = {
    pluginId: entry.pluginId,
    version: entry.version,
    api,
    slots: registrations.slots,
    ...PLACEHOLDER_REGISTRATIONS,
  };

  let settled = false;
  try {
    await withTimeout(
      Promise.resolve().then(() => definition.setup(ctx)),
      deps.setupTimeoutMs ?? SETUP_TIMEOUT_MS,
      "setup",
    );
    settled = true;
  } finally {
    // Sealed even on failure or timeout, so a late register() from a stuck setup cannot leak in.
    const committed = registrations.finish();
    if (settled && committed) {
      deps.registry.commit(entry.pluginId, committed, {
        pluginId: ctx.pluginId,
        version: ctx.version,
        api: ctx.api,
        t: (key) => key,
        locale: ref("en"),
      });
    }
  }
}

/**
 * Loads every listed panel entry. Failures only skip the affected plugin and are logged, so a
 * broken plugin never blocks the panel or the other plugins.
 */
export async function loadPanelPlugins(deps: PanelPluginLoaderDeps): Promise<void> {
  let entries: PluginUiEntry[];
  try {
    entries = await deps.list();
  } catch (error) {
    deps.log("[plugins] could not list panel entries", error);
    return;
  }
  if (entries.length === 0) {
    return;
  }
  try {
    await deps.prepareHost();
  } catch (error) {
    deps.log("[plugins] could not prepare the shared runtime", error);
    return;
  }
  await Promise.all(
    entries.map(async (entry) => {
      try {
        await loadEntry(entry, deps);
      } catch (error) {
        deps.log(`[plugin:${entry.pluginId}] load failed`, error);
      }
    }),
  );
}
