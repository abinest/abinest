import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { type App } from "vue";

/** Shared TanStack Query client — server state lives here, not in Pinia. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function registerQuery(app: App): void {
  app.use(VueQueryPlugin, { queryClient });
}
