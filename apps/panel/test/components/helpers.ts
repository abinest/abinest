import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import { i18n } from "@/plugins/i18n";

/** A fresh query cache per mount, so one test's directory never reaches the next. */
export function queryPlugin() {
  // Typed away because `mount` expects one element type across the whole plugin list.
  return [VueQueryPlugin, { queryClient: new QueryClient() }] as never;
}

/** Global plugins the room components expect from the app shell. */
export function globalConfig() {
  return {
    plugins: [i18n, [VueQueryPlugin, { queryClient: new QueryClient() }]] as never,
  };
}
