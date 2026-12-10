import { parsePanelPluginDefinition } from "@abinest/plugin-sdk-panel";
import { computed, type Ref } from "vue";

import type { SetupRegistrations, SlotRegistry } from "./panel-plugin-registry";
import type { PluginUiEntry } from "@abinest/contracts";
import type {
  PanelPluginCtx,
  PanelPluginNavigation,
  PanelPluginRealtime,
  PanelPluginRuntimeCtx,
  PluginApi,
  PluginTranslate,
} from "@abinest/plugin-sdk-panel";

export const SETUP_TIMEOUT_MS = 10_000;

/** The slice of vue-i18n a plugin's `t` needs; injected so the loader stays free of app singletons. */
export interface PluginI18nSource {
  locale: Readonly<Ref<string>>;
  has(key: string, locale: string): boolean;
  translate(key: string, values: Readonly<Record<string, string | number>>, locale: string): string;
}

export interface PanelPluginLoaderDeps {
  list(): Promise<PluginUiEntry[]>;
  /** Exposes the shared Vue and Naive UI on `window.__ABINEST__`; runs once, only when entries exist. */
  prepareHost(): Promise<void>;
  attachStyle(url: string): Promise<void>;
  importScript(url: string): Promise<unknown>;
  createApi(pluginId: string): PluginApi;
  createRealtime(pluginId: string): PanelPluginRealtime;
  currentUser: PanelPluginRuntimeCtx["me"];
  avatarUrl: PanelPluginRuntimeCtx["avatarUrl"];
  openRoom: PanelPluginNavigation["openRoom"];
  registry: SlotRegistry;
  i18n: PluginI18nSource;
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

const FALLBACK_LOCALE = "en";

/** Resolves keys under `plugins.<pluginId>.`: current locale, then `en`, then the key itself. */
export function createPluginTranslate(pluginId: string, source: PluginI18nSource): PluginTranslate {
  return (key, values = {}) => {
    const full = `plugins.${pluginId}.${key}`;
    for (const locale of [source.locale.value, FALLBACK_LOCALE]) {
      if (source.has(full, locale)) {
        return source.translate(full, values, locale);
      }
    }
    return key;
  };
}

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
    composer: registrations.composer,
    embeds: registrations.embeds,
    rooms: registrations.rooms,
    i18n: registrations.i18n,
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
        t: createPluginTranslate(entry.pluginId, deps.i18n),
        locale: computed(() => deps.i18n.locale.value),
        realtime: deps.createRealtime(entry.pluginId),
        me: deps.currentUser,
        avatarUrl: deps.avatarUrl,
        navigation: { openRoom: deps.openRoom },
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
