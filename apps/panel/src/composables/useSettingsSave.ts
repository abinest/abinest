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
import { type SettingChange } from "@/composables/useSettingsGroup";
import { useSaveBarEntry } from "@/composables/useSettingsSaveBar";

/** The part of a group draft that saving needs, without its per-group types. */
export interface SaveableDraft {
  group: SystemSettingGroup;
  patch: { readonly value: object | undefined };
  invalidFields: { readonly value: ReadonlySet<string> };
  changes: { readonly value: SettingChange[] };
  reset(): void;
}

/** How the save bar names a draft and its changed fields. */
export interface DraftText {
  /** Locale key of the group's name. */
  title: string;
  /** Locale key per field. */
  labels: Record<string, string>;
  /** `undefined` falls back to the default rendering. */
  format?(field: string, value: unknown): string | undefined;
}

/** One tab's Save: a single patch with the group's changed fields. */
export function useSettingsSave(draft: SaveableDraft, text: DraftText) {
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
      if (["general", "calls", "files", "access", "security"].includes(draft.group)) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.system.public });
      }
      if (draft.group === "updates") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.system.update });
      }
      if (draft.group === "plugins") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.plugins.list });
      }
    },
    onError: (failure: unknown) => {
      error.value = messageFor(failure);
    },
  });

  /** Leaves the success message to the caller, so one Save over several groups reports once. */
  async function persist(): Promise<boolean> {
    const patch = draft.patch.value;
    if (!patch || invalid.value || mutation.isPending.value) {
      return false;
    }
    error.value = null;
    // `onError` already surfaces the failure.
    return mutation.mutateAsync(patch).then(
      () => true,
      () => false,
    );
  }

  async function save(): Promise<void> {
    if (await persist()) {
      message.success(t("systemSettings.saved"));
    }
  }

  function reset(): void {
    error.value = null;
    draft.reset();
  }

  function formatValue(change: SettingChange, value: unknown): string {
    if (change.secret) {
      return value ? "••••••" : "—";
    }
    const own = text.format?.(change.field, value);
    if (own !== undefined) {
      return own;
    }
    if (typeof value === "boolean") {
      return t(value ? "systemSettings.saveBar.on" : "systemSettings.saveBar.off");
    }
    const empty = value === null || value === "" || Number.isNaN(value);
    return empty ? "—" : Array.isArray(value) ? value.join(", ") : String(value);
  }

  useSaveBarEntry({
    label: () => t(text.title),
    changes: () =>
      draft.changes.value.map((change) => ({
        field: change.field,
        label: t(text.labels[change.field] ?? change.field),
        from: formatValue(change, change.from),
        to: formatValue(change, change.to),
      })),
    dirty,
    invalid,
    error,
    save: persist,
    reset,
  });

  return { dirty, saving: mutation.isPending, save };
}
