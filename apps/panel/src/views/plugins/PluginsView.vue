<script setup lang="ts">
import { type PluginListItem } from "@abinest/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  NAlert,
  NButton,
  NEmpty,
  NFlex,
  NInput,
  NList,
  NRadioButton,
  NRadioGroup,
  NSelect,
  NSkeleton,
  NText,
  useMessage,
} from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { pluginsApi } from "@/api/plugins.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PluginRow from "@/components/plugins/PluginRow.vue";
import PluginUninstallDialog from "@/components/plugins/PluginUninstallDialog.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { type PluginFilter, filterPluginItems } from "@/lib/plugin-filter";
import { type PluginCategoryFilter, offeredCategories } from "@/lib/plugin-listing";
import {
  PLUGIN_GROUP_ORDER,
  type PluginAction,
  type PluginGroup,
  groupPluginItems,
} from "@/lib/plugin-state";

const { t } = useI18n();
const { messageFor } = useErrorMessage();
const message = useMessage();
const queryClient = useQueryClient();

const filter = ref<PluginFilter>("all");
const search = ref("");
const category = ref<PluginCategoryFilter>("all");
const needsReload = ref(false);

const busy = ref<Record<string, PluginAction | undefined>>({});
const errors = ref<Record<string, string | undefined>>({});

const uninstallTarget = ref<string | null>(null);
const uninstallError = ref<string | null>(null);

const listQuery = useQuery({
  queryKey: queryKeys.plugins.list,
  queryFn: () => pluginsApi.list(),
});

const registryAvailable = computed(() => listQuery.data.value?.registry.available ?? true);
const items = computed(() => listQuery.data.value?.data ?? []);
const visibleItems = computed(() =>
  filterPluginItems(items.value, filter.value, search.value, category.value),
);

const categories = computed(() => offeredCategories(items.value));
const categoryOptions = computed(() => [
  { value: "all", label: t("plugins.filterAllCategories") },
  ...categories.value.map((value) => ({ value, label: t(`plugins.categoryNames.${value}`) })),
]);

watch(categories, (offered) => {
  if (category.value !== "all" && !offered.includes(category.value)) {
    category.value = "all";
  }
});

const GROUP_KEYS: Record<PluginGroup, string> = {
  attention: "plugins.groupAttention",
  installed: "plugins.groupInstalled",
  available: "plugins.groupAvailable",
};

const groups = computed(() => {
  const grouped = groupPluginItems(visibleItems.value, registryAvailable.value);
  return PLUGIN_GROUP_ORDER.map((id) => ({ id, items: grouped[id] })).filter(
    (group) => group.items.length > 0,
  );
});

function clearSearch(): void {
  search.value = "";
  filter.value = "all";
  category.value = "all";
}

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
    needsReload.value = true;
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
    needsReload.value = true;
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

function refresh(): void {
  void listQuery.refetch();
}

function keyOf(item: PluginListItem): string {
  return item.pluginId;
}
</script>

<template>
  <NFlex vertical class="plugins-page">
    <NFlex align="center" justify="space-between">
      <PageTitle :title="t('plugins.title')" />
      <NButton quaternary :loading="listQuery.isFetching.value" @click="refresh">
        {{ t("plugins.refresh") }}
      </NButton>
    </NFlex>

    <NAlert v-if="listQuery.data.value && !registryAvailable" type="warning" :show-icon="false">
      {{ t("plugins.registryDown") }}
    </NAlert>
    <NAlert v-if="needsReload" type="info" :show-icon="false">
      {{ t("plugins.reloadHint") }}
    </NAlert>

    <div class="plugins-toolbar">
      <NRadioGroup v-model:value="filter" role="group" :aria-label="t('plugins.filterLabel')">
        <NRadioButton value="all">{{ t("plugins.filterAll") }}</NRadioButton>
        <NRadioButton value="installed">{{ t("plugins.filterInstalled") }}</NRadioButton>
        <NRadioButton value="available">{{ t("plugins.filterAvailable") }}</NRadioButton>
      </NRadioGroup>
      <NSelect
        v-if="categories.length > 0"
        v-model:value="category"
        class="plugin-category"
        :options="categoryOptions"
        :aria-label="t('plugins.categoryFilterLabel')"
      />
      <NInput
        v-model:value="search"
        class="plugin-search"
        clearable
        :placeholder="t('plugins.searchPlaceholder')"
        :input-props="{
          type: 'search',
          autocomplete: 'off',
          'aria-label': t('plugins.searchPlaceholder'),
        }"
      />
    </div>

    <NText v-if="listQuery.isError.value" type="error">
      {{ messageFor(listQuery.error.value) }}
    </NText>
    <div v-else-if="listQuery.isPending.value" class="plugins-skeleton" aria-busy="true">
      <NSkeleton v-for="n in 3" :key="n" height="62px" />
      <NText depth="3" class="plugins-sr-only">{{ t("plugins.loading") }}</NText>
    </div>
    <NEmpty v-else-if="items.length === 0" :description="t('plugins.empty')">
      <template #extra>
        <NText depth="3">{{ t("plugins.emptyHint") }}</NText>
      </template>
    </NEmpty>
    <NEmpty v-else-if="visibleItems.length === 0" :description="t('plugins.noMatches')">
      <template #extra>
        <NButton size="small" @click="clearSearch">{{ t("plugins.clearSearch") }}</NButton>
      </template>
    </NEmpty>
    <section v-for="group in groups" v-else :key="group.id" class="plugin-group">
      <NText strong class="plugin-group-title">
        {{ t(GROUP_KEYS[group.id]) }}
        <NText depth="3" class="plugin-group-count">{{ group.items.length }}</NText>
      </NText>
      <NList bordered>
        <PluginRow
          v-for="item in group.items"
          :key="keyOf(item)"
          :item="item"
          :registry-available="registryAvailable"
          :busy-action="busy[item.pluginId] ?? null"
          :error="errors[item.pluginId] ?? null"
          @install="onInstall"
          @update="onUpdate"
          @toggle="onToggle"
          @uninstall="onUninstall"
        />
      </NList>
    </section>

    <PluginUninstallDialog
      :show="uninstallTarget !== null"
      :plugin-id="uninstallTarget ?? ''"
      :loading="uninstallMutation.isPending.value"
      :error="uninstallError"
      @update:show="onDialogVisibility"
      @confirm="onConfirmUninstall"
    />
  </NFlex>
</template>

<style scoped>
.plugins-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.plugin-category {
  flex: 0 1 14rem;
}

.plugin-search {
  flex: 1 1 14rem;
  max-width: 20rem;
}

.plugins-skeleton {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plugins-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.plugin-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plugin-group-title {
  font-size: 13px;
}

.plugin-group-count {
  margin-left: 4px;
  font-variant-numeric: tabular-nums;
}
</style>
