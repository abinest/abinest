import { APPEARANCE_PREFERENCE_KEYS } from "@abinest/contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed, watch } from "vue";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { setLocale, type AppLocale } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useThemeStore, type ThemeMode } from "@/stores/theme.store";

/**
 * Applies saved appearance once the signed-in preference document loads.
 * A null key leaves the local theme or locale alone.
 */
export function useAccountAppearance(): void {
  const auth = useAuthStore();
  const theme = useThemeStore();
  const preferencesQuery = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: () => preferencesApi.get(),
    enabled: computed(() => auth.user != null),
  });

  watch(
    () => preferencesQuery.data.value,
    (preferences) => {
      if (!preferences) {
        return;
      }
      const nextTheme = preferences[APPEARANCE_PREFERENCE_KEYS.theme];
      if (nextTheme === "light" || nextTheme === "dark") {
        theme.set(nextTheme satisfies ThemeMode);
      }
      const nextLocale = preferences[APPEARANCE_PREFERENCE_KEYS.locale];
      if (nextLocale === "en" || nextLocale === "tr") {
        setLocale(nextLocale satisfies AppLocale);
      }
    },
    { immediate: true },
  );
}
