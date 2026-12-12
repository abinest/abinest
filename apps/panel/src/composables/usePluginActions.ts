import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { useMessage } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import { pluginsApi } from "@/api/plugins.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { type PluginAction } from "@/lib/plugin-state";

// Module scope: the hint has to survive moving between the list and a detail page.
export const needsPluginReload = ref(false);

export function usePluginActions() {
  const { t } = useI18n();
  const { messageFor } = useErrorMessage();
  const message = useMessage();
  const queryClient = useQueryClient();

  const busy = ref<Record<string, PluginAction | undefined>>({});
  const errors = ref<Record<string, string | undefined>>({});
  const uninstallTarget = ref<string | null>(null);
  const uninstallError = ref<string | null>(null);

  function begin(pluginId: string, action: PluginAction): void {
    busy.value = { ...busy.value, [pluginId]: action };
  }

  function settle(pluginId: string): void {
    busy.value = { ...busy.value, [pluginId]: undefined };
  }

  function succeed(pluginId: string): void {
    errors.value = { ...errors.value, [pluginId]: undefined };
    void queryClient.invalidateQueries({ queryKey: queryKeys.plugins.list });
    void queryClient.invalidateQueries({ queryKey: queryKeys.commands.all });
  }

  function fail(pluginId: string, error: unknown): void {
    errors.value = { ...errors.value, [pluginId]: messageFor(error) };
  }

  const installMutation = useMutation({
    mutationFn: (pluginId: string) => pluginsApi.install(pluginId),
    onMutate: (pluginId) => begin(pluginId, "install"),
    onSuccess: (data, pluginId) => {
      succeed(pluginId);
      needsPluginReload.value = true;
      // A plugin that failed to start is shown by its state, not by a success-only message.
      if (data.install?.running !== false) {
        message.success(t("plugins.installed"));
      }
    },
    onError: (error, pluginId) => fail(pluginId, error),
    onSettled: (_data, _error, pluginId) => settle(pluginId),
  });

  const updateMutation = useMutation({
    mutationFn: (pluginId: string) => pluginsApi.update(pluginId),
    onMutate: (pluginId) => begin(pluginId, "update"),
    onSuccess: (data, pluginId) => {
      succeed(pluginId);
      needsPluginReload.value = true;
      if (data.install?.running !== false) {
        message.success(t("plugins.updated"));
      }
    },
    onError: (error, pluginId) => fail(pluginId, error),
    onSettled: (_data, _error, pluginId) => settle(pluginId),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { pluginId: string; enabled: boolean }) =>
      pluginsApi.setEnabled(input.pluginId, input.enabled),
    onMutate: (input) => begin(input.pluginId, "toggle"),
    onSuccess: (_data, input) => {
      succeed(input.pluginId);
      message.success(t(input.enabled ? "plugins.enabled" : "plugins.disabled"));
    },
    onError: (error, input) => fail(input.pluginId, error),
    onSettled: (_data, _error, input) => settle(input.pluginId),
  });

  const uninstallMutation = useMutation({
    mutationFn: (input: { pluginId: string; purgeData: boolean }) =>
      pluginsApi.uninstall(input.pluginId, { purgeData: input.purgeData }),
    onMutate: (input) => {
      uninstallError.value = null;
      begin(input.pluginId, "uninstall");
    },
    onSuccess: (_data, input) => {
      succeed(input.pluginId);
      uninstallTarget.value = null;
      message.success(t("plugins.uninstalled"));
    },
    onError: (error) => {
      uninstallError.value = messageFor(error);
    },
    onSettled: (_data, _error, input) => settle(input.pluginId),
  });

  function onInstall(pluginId: string): void {
    installMutation.mutate(pluginId);
  }

  function onUpdate(pluginId: string): void {
    updateMutation.mutate(pluginId);
  }

  function onToggle(pluginId: string, enabled: boolean): void {
    toggleMutation.mutate({ pluginId, enabled });
  }

  function onUninstall(pluginId: string): void {
    uninstallError.value = null;
    uninstallTarget.value = pluginId;
  }

  function onConfirmUninstall(purgeData: boolean): void {
    if (uninstallTarget.value !== null) {
      uninstallMutation.mutate({ pluginId: uninstallTarget.value, purgeData });
    }
  }

  function onDialogVisibility(show: boolean): void {
    if (!show) {
      uninstallTarget.value = null;
    }
  }

  return {
    busy,
    errors,
    uninstallTarget,
    uninstallError,
    uninstalling: uninstallMutation.isPending,
    onInstall,
    onUpdate,
    onToggle,
    onUninstall,
    onConfirmUninstall,
    onDialogVisibility,
  };
}
