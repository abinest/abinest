<script setup lang="ts">
import { type PluginListItem } from "@abinest/contracts";
import { NFlex, NListItem, NTag, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

import PluginActionButtons from "@/components/plugins/PluginActionButtons.vue";
import PluginIcon from "@/components/plugins/PluginIcon.vue";
import { categoryOf, entryTitle } from "@/lib/plugin-listing";
import {
  PLUGIN_NOTICE_KEYS,
  PLUGIN_STATE_KEYS,
  PLUGIN_STATE_TAG_TYPES,
  type PluginAction,
  derivePluginState,
} from "@/lib/plugin-state";

const props = defineProps<{
  item: PluginListItem;
  registryAvailable: boolean;
  busyAction: PluginAction | null;
  error: string | null;
}>();

const emit = defineEmits<{
  install: [pluginId: string];
  update: [pluginId: string];
  toggle: [pluginId: string, enabled: boolean];
  uninstall: [pluginId: string];
}>();

const { t } = useI18n();

const derived = computed(() => derivePluginState(props.item, props.registryAvailable));

const title = computed(() => entryTitle(props.item));
const category = computed(() => categoryOf(props.item));
const installedVersion = computed(() => props.item.install?.version ?? null);
const latestVersion = computed(() => props.item.registry?.latestVersion ?? null);
const updateTo = computed(() => derived.value?.actions.update?.to ?? null);
const note = computed(() => {
  const notice = derived.value?.notice ?? null;
  return notice === null ? null : t(PLUGIN_NOTICE_KEYS[notice]);
});
</script>

<template>
  <NListItem v-if="derived">
    <div class="plugin-row">
      <PluginIcon :icon-url="item.listing.iconUrl" :title="title" />

      <div class="plugin-row-main">
        <NFlex align="center" :size="8" :wrap="true">
          <RouterLink
            class="plugin-row-name"
            :to="{ name: 'plugin-detail', params: { pluginId: item.pluginId } }"
          >
            {{ title }}
          </RouterLink>
          <NTag size="small" round :type="PLUGIN_STATE_TAG_TYPES[derived.state]" :bordered="false">
            {{ t(PLUGIN_STATE_KEYS[derived.state]) }}
          </NTag>
          <NTag v-if="category" size="small">{{ t(`plugins.categoryNames.${category}`) }}</NTag>
        </NFlex>

        <NText v-if="item.listing.name" depth="3" class="plugin-row-meta plugin-row-id">
          {{ item.pluginId }}
        </NText>
        <NText v-if="item.listing.description" depth="2" class="plugin-row-description">
          {{ item.listing.description }}
        </NText>

        <NText v-if="updateTo && installedVersion" depth="3" class="plugin-row-meta">
          {{ installedVersion }} → {{ updateTo }}
        </NText>
        <NText v-else-if="installedVersion" depth="3" class="plugin-row-meta">
          {{ t("plugins.installedVersion", { version: installedVersion }) }}
        </NText>
        <NText v-else-if="latestVersion" depth="3" class="plugin-row-meta">
          {{ t("plugins.latestVersion", { version: latestVersion }) }}
        </NText>

        <NText v-if="note" depth="3" class="plugin-row-meta">{{ note }}</NText>
        <NText v-if="error" type="error" class="plugin-row-meta">{{ error }}</NText>
      </div>

      <PluginActionButtons
        class="plugin-row-actions"
        :plugin-id="item.pluginId"
        :actions="derived.actions"
        :busy-action="busyAction"
        @install="emit('install', $event)"
        @update="emit('update', $event)"
        @toggle="(id, enabled) => emit('toggle', id, enabled)"
        @uninstall="emit('uninstall', $event)"
      />
    </div>
  </NListItem>
</template>

<style scoped>
.plugin-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
}

.plugin-row-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.plugin-row-name {
  color: var(--text-color-1);
  font-weight: 600;
  text-decoration: none;
}

.plugin-row-name:hover {
  text-decoration: underline;
}

.plugin-row-name,
.plugin-row-id,
.plugin-row-description {
  overflow-wrap: anywhere;
}

.plugin-row-description {
  font-size: 13px;
}

.plugin-row-meta {
  font-size: 12px;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 560px) {
  .plugin-row {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .plugin-row-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
</style>
