import {
  type SystemSettingGroup,
  type SystemSettingPatch,
  type SystemSettingsResponse,
} from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { queryKeys } from "@/api/query-keys";
import { systemApi } from "@/api/system.api";
import { useErrorMessage } from "@/composables/useErrorMessage";

/** The part of a group draft that saving needs, without its per-group types. */
export interface SaveableDraft {
  group: SystemSettingGroup;
  patch: { readonly value: object | undefined };
  invalidFields: { readonly value: ReadonlySet<string> };
  reset(): void;
}

/** One tab's Save: a single patch with the group's changed fields. */
export function useSettingsSave(draft: SaveableDraft) {
  const queryClient = useQueryClient();
  const message = useMessage();
  const { t } = useI18n();
  const { messageFor } = useErrorMessage();
  const error = ref<string | null>(null);

  const dirty = computed(() => draft.patch.value !== undefined);
  const invalid = computed(() => draft.invalidFields.value.size > 0);

  const mutation = useMutation({
    async mutationFn(patch: object) {
      // Safe: each draft builds its patch from its own group.
      const next = await systemApi.patchSystemSettings(
        draft.group,
        patch as SystemSettingPatch<SystemSettingGroup>,
      );
      queryClient.setQueryData<SystemSettingsResponse>(
        queryKeys.system.settings,
        (current) =>
          current && { ...current, settings: { ...current.settings, [draft.group]: next } },
      );
      draft.reset();
      // Other screens read data that these groups change.
      if (draft.group === "general" || draft.group === "calls" || draft.group === "files") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.system.public });
      }
      if (draft.group === "updates") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.system.update });
      }
      if (draft.group === "plugins") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.plugins.list });
      }
    },
    onSuccess: () => {
      message.success(t("systemSettings.saved"));
    },
    onError: (failure: unknown) => {
      error.value = messageFor(failure);
    },
  });

  function save(): void {
    const patch = draft.patch.value;
    if (!patch || invalid.value || mutation.isPending.value) {
      return;
    }
    error.value = null;
    mutation.mutate(patch);
  }

  return { dirty, invalid, saving: mutation.isPending, error, save };
}
