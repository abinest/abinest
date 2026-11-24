import * as Vue from "vue";

import { http } from "@/api/http";
import { pluginsUiApi } from "@/api/plugins-ui.api";
import { createPluginApi } from "@/lib/panel-plugin-api";
import { loadPanelPlugins } from "@/lib/panel-plugin-loader";
import { createSetupRegistrations, panelSlots } from "@/lib/panel-plugin-registry";
import { normalizeError } from "@/lib/problem-detail";
import { i18n, SUPPORTED_LOCALES } from "@/plugins/i18n";

async function prepareHost(): Promise<void> {
  // Loaded lazily: users without any plugin UI never download the full Naive UI namespace.
  const naiveUi = await import("naive-ui");
  window.__ABINEST__ = {
    vue: Vue,
    naiveUi,
    versions: { vue: Vue.version, naiveUi: naiveUi.version },
  };
}

function attachStyle(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    link.onload = () => resolve();
    link.onerror = () => reject(new Error(`stylesheet failed to load: ${url}`));
    document.head.append(link);
  });
}

panelSlots.bindCatalogTarget({
  locales: SUPPORTED_LOCALES,
  mergeLocaleMessage: (locale, messages) => {
    i18n.global.mergeLocaleMessage(locale, messages);
  },
});

let loading: Promise<void> | undefined;

/** Runs once per page load; later calls share the first run. A disabled plugin's UI goes away on reload. */
export function loadPanelPluginsOnce(): Promise<void> {
  loading ??= loadPanelPlugins({
    list: () => pluginsUiApi.list(),
    prepareHost,
    attachStyle,
    importScript: (url) => import(/* @vite-ignore */ url) as Promise<unknown>,
    createApi: (pluginId) =>
      createPluginApi(pluginId, { request: (config) => http.request(config) }, normalizeError),
    createRegistrations: createSetupRegistrations,
    registry: panelSlots,
    log: (message, error) => console.error(message, error),
  });
  return loading;
}
