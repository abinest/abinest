import { SYSTEM_PREFERENCE_KEYS } from "@abinest/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { systemApi } from "@/api/system.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { isUpdateBannerVisible } from "@/lib/update-banner";
import { useAuthStore } from "@/stores/auth.store";

const STATUS_STALE_MS = 60 * 60 * 1000;

/** Admin-only update banner state: the status query, visibility, and per-version dismissal. */
export function useUpdateBanner() {
  const auth = useAuthStore();
  const queryClient = useQueryClient();
  const message = useMessage();
  const { t } = useI18n();
  const { messageFor } = useErrorMessage();

  const isAdmin = computed(() => auth.user?.role === "ADMIN");
  const dismissError = ref<string | null>(null);

  const statusQuery = useQuery({
    queryKey: queryKeys.system.update,
    queryFn: () => systemApi.getUpdateStatus(),
    enabled: isAdmin,
    staleTime: STATUS_STALE_MS,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const preferencesQuery = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: () => preferencesApi.get(),
    enabled: isAdmin,
  });

  const update = computed(() => {
    const status = statusQuery.data.value;
    return isAdmin.value && isUpdateBannerVisible(status, preferencesQuery.data.value)
      ? status
      : null;
  });

  const dismiss = useMutation({
    mutationFn: (version: string) =>
      preferencesApi.update({ [SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion]: version }),
    onSuccess: (next, version) => {
      dismissError.value = null;
      queryClient.setQueryData(queryKeys.preferences, next);
      message.success(t("update.dismissed", { version }));
    },
    onError: (error: unknown) => {
      dismissError.value = messageFor(error);
    },
  });

  function dismissShown(): void {
    if (update.value) {
      dismiss.mutate(update.value.latest);
    }
  }

  return {
    update,
    dismissing: dismiss.isPending,
    dismissError,
    dismissShown,
  };
}
