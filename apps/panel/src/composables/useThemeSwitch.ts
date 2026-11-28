import { APPEARANCE_PREFERENCE_KEYS, updatePreferencesSchema } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed } from "vue";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useThemeStore, type ThemeMode } from "@/stores/theme.store";

export function useThemeSwitch() {
  const queryClient = useQueryClient();
  const theme = useThemeStore();
  const { messageFor } = useErrorMessage();

  const mutation = useMutation({
    mutationFn: (mode: ThemeMode) =>
      preferencesApi.update(
        updatePreferencesSchema.parse({ [APPEARANCE_PREFERENCE_KEYS.theme]: mode }),
      ),
    onSuccess: (next, mode) => {
      queryClient.setQueryData(queryKeys.preferences, next);
      theme.set(mode);
    },
  });

  function select(mode: ThemeMode): void {
    if (mode !== theme.mode && !mutation.isPending.value) {
      mutation.mutate(mode);
    }
  }

  return {
    mode: computed(() => theme.mode),
    pending: computed(() => (mutation.isPending.value ? (mutation.variables.value ?? null) : null)),
    error: computed(() => (mutation.error.value ? messageFor(mutation.error.value) : null)),
    clearError: () => {
      if (mutation.isError.value) {
        mutation.reset();
      }
    },
    select,
  };
}
