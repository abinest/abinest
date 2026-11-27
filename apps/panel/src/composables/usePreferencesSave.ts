import { type UpdatePreferencesInput, updatePreferencesSchema } from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { useMessage } from "naive-ui";
import { computed, ref, shallowRef } from "vue";
import { useI18n } from "vue-i18n";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";

/** One tab's draft and Save: only the user's edits are held, on top of the shown values. */
export function usePreferencesSave<T extends UpdatePreferencesInput>(
  shown: () => T,
  onSaved?: (patch: Partial<T>) => void,
) {
  const queryClient = useQueryClient();
  const message = useMessage();
  const { t } = useI18n();
  const { messageFor } = useErrorMessage();

  const edits = shallowRef<Partial<T>>({});
  const error = ref<string | null>(null);

  const values = computed<T>(() => ({ ...shown(), ...edits.value }));

  const patch = computed(() => {
    const stored: Record<string, unknown> = shown();
    return Object.fromEntries(
      Object.entries(edits.value).filter(([key, value]) => value !== stored[key]),
      // Safe: built only from the edited keys.
    ) as Partial<T>;
  });

  const dirty = computed(() => Object.keys(patch.value).length > 0);

  const mutation = useMutation({
    mutationFn: (input: Partial<T>) => preferencesApi.update(updatePreferencesSchema.parse(input)),
    onSuccess: (next, saved) => {
      queryClient.setQueryData(queryKeys.preferences, next);
      edits.value = {};
      // Runs before the toast so a language change is reflected in it.
      onSaved?.(saved);
      message.success(t("preferences.saved"));
    },
    onError: (failure: unknown) => {
      error.value = messageFor(failure);
    },
  });

  function set<K extends keyof T>(key: K, value: T[K]): void {
    edits.value = { ...edits.value, [key]: value };
  }

  function save(): void {
    if (!dirty.value || mutation.isPending.value) {
      return;
    }
    error.value = null;
    mutation.mutate(patch.value);
  }

  return { values, dirty, saving: mutation.isPending, error, set, save };
}
