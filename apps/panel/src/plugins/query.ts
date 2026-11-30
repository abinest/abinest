import { focusManager, QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { type App } from "vue";

// The library only watches `visibilitychange`, which does not fire when focus moves between two
// windows that are both visible.
focusManager.setEventListener((onFocus) => {
  const listener = () => onFocus();
  window.addEventListener("focus", listener);
  window.addEventListener("visibilitychange", listener);
  return () => {
    window.removeEventListener("focus", listener);
    window.removeEventListener("visibilitychange", listener);
  };
});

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
