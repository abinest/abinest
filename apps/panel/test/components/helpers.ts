import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";

import { i18n } from "@/plugins/i18n";

/** Global plugins the room components expect from the app shell. */
export function globalConfig() {
  return {
    plugins: [i18n, [VueQueryPlugin, { queryClient: new QueryClient() }]] as never,
  };
}
