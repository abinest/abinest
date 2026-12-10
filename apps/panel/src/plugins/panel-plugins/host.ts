import * as Vue from "vue";

import { http } from "@/api/http";
import { pluginsUiApi } from "@/api/plugins-ui.api";
import { createPluginApi } from "@/lib/panel-plugin-api";
import { loadPanelPlugins } from "@/lib/panel-plugin-loader";
import { createPluginNavigation } from "@/lib/panel-plugin-navigation";
import { createSetupRegistrations, panelSlots } from "@/lib/panel-plugin-registry";
import { pluginAvatarUrl, toPanelUser } from "@/lib/panel-plugin-user";
import { normalizeError } from "@/lib/problem-detail";
import { i18n, SUPPORTED_LOCALES, type AppLocale } from "@/plugins/i18n";
import { pluginRealtime } from "@/plugins/panel-plugins/realtime";
import { router } from "@/router";
import { useAuthStore } from "@/stores/auth.store";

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

// Plugins only see supported locales; anything else resolves like the default.
const asLocale = (locale: string): AppLocale =>
  SUPPORTED_LOCALES.find((supported) => supported === locale) ?? "en";

panelSlots.bindCatalogTarget({
  locales: SUPPORTED_LOCALES,
  mergeLocaleMessage: (locale, messages) => {
    i18n.global.mergeLocaleMessage(asLocale(locale), messages);
  },
});

const navigation = createPluginNavigation((location, replace) => {
  void (replace ? router.replace(location) : router.push(location));
});

let loading: Promise<void> | undefined;

/** Runs once per page load; later calls share the first run. A disabled plugin's UI goes away on reload. */
export function loadPanelPluginsOnce(): Promise<void> {
  const authStore = useAuthStore();
  loading ??= loadPanelPlugins({
    list: () => pluginsUiApi.list(),
    prepareHost,
    attachStyle,
    importScript: (url) => import(/* @vite-ignore */ url) as Promise<unknown>,
    createApi: (pluginId) =>
      createPluginApi(pluginId, { request: (config) => http.request(config) }, normalizeError),
    createRealtime: pluginRealtime.createRealtime,
    currentUser: () => toPanelUser(authStore.user),
    avatarUrl: pluginAvatarUrl,
    openRoom: navigation.openRoom,
    createRegistrations: createSetupRegistrations,
    registry: panelSlots,
    i18n: {
      locale: i18n.global.locale,
      has: (key, locale) => i18n.global.te(key, asLocale(locale)),
      translate: (key, values, locale) => i18n.global.t(key, values, { locale: asLocale(locale) }),
    },
    log: (message, error) => console.error(message, error),
  });
  return loading;
}
