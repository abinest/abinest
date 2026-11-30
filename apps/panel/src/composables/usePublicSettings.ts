import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, type ComputedRef } from "vue";

import { publicSettingsApi } from "@/api/public-settings.api";
import { queryKeys } from "@/api/query-keys";

export const APP_NAME_STORAGE_KEY = "abinest.appName";
const DEFAULT_APP_NAME = "abinest";

// Storage can throw in private windows or when site data is blocked.
function readStoredName(): string | null {
  try {
    return localStorage.getItem(APP_NAME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeName(name: string): void {
  try {
    localStorage.setItem(APP_NAME_STORAGE_KEY, name);
  } catch {
    // Only the next visit's first paint depends on it.
  }
}

export function usePublicSettings(): {
  appName: ComputedRef<string>;
  /** Not stored like the name: offering a call needs a current answer. */
  callsEnabled: ComputedRef<boolean>;
  refresh: () => Promise<void>;
} {
  const queryClient = useQueryClient();
  const stored = readStoredName();
  const settings = useQuery({
    queryKey: queryKeys.system.public,
    async queryFn() {
      const next = await publicSettingsApi.read();
      storeName(next.appName);
      return next;
    },
    refetchOnWindowFocus: "always",
  });
  return {
    appName: computed(() => settings.data.value?.appName ?? stored ?? DEFAULT_APP_NAME),
    callsEnabled: computed(() => settings.data.value?.callsEnabled === true),
    refresh: () => queryClient.invalidateQueries({ queryKey: queryKeys.system.public }),
  };
}
