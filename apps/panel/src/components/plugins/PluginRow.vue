<script setup lang="ts">
import { type PluginListItem } from "@abinest/contracts";
import { NAvatar, NButton, NFlex, NListItem, NTag, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { avatarLetter, categoryOf, entryTitle } from "@/lib/plugin-listing";
import { type PluginAction, type PluginState, derivePluginState } from "@/lib/plugin-state";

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
const busy = computed(() => props.busyAction !== null);

const TAG_TYPES: Record<PluginState, "default" | "success" | "error" | "warning" | "info"> = {
  available: "info",
  incompatible: "warning",
  local: "default",
  failed: "error",
  disabled: "default",
  running: "success",
};

const STATE_KEYS: Record<PluginState, string> = {
  available: "plugins.stateAvailable",
  incompatible: "plugins.stateIncompatible",
  local: "plugins.stateLocal",
  failed: "plugins.stateFailed",
  disabled: "plugins.stateDisabled",
  running: "plugins.stateRunning",
};

const title = computed(() => entryTitle(props.item));
const initial = computed(() => avatarLetter(title.value));
const category = computed(() => categoryOf(props.item));
const installedVersion = computed(() => props.item.install?.version ?? null);
const latestVersion = computed(() => props.item.registry?.latestVersion ?? null);
const updateTo = computed(() => derived.value?.actions.update?.to ?? null);

const note = computed(() => {
  if (derived.value?.notice === "incompatible") {
    return t("plugins.noticeIncompatible");
  }
  if (derived.value?.notice === "local") {
    return t("plugins.noticeLocal");
  }
  return null;
});
</script>

<template>
  <NListItem v-if="derived">
    <div class="plugin-row">
      <NAvatar class="plugin-row-icon" :size="36" aria-hidden="true">{{ initial }}</NAvatar>

      <div class="plugin-row-main">
        <NFlex align="center" :size="8" :wrap="true">
          <NText strong class="plugin-row-name">{{ title }}</NText>
          <NTag size="small" round :type="TAG_TYPES[derived.state]" :bordered="false">
            {{ t(STATE_KEYS[derived.state]) }}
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

      <NFlex class="plugin-row-actions" align="center" :size="8" :wrap="true">
        <NButton
          v-if="derived.actions.install"
          type="primary"
          size="small"
          :loading="busyAction === 'install'"
          :disabled="busy"
          @click="emit('install', item.pluginId)"
        >
          {{ t("plugins.install") }}
        </NButton>
        <NButton
          v-if="derived.actions.update"
          type="primary"
          size="small"
          :loading="busyAction === 'update'"
          :disabled="busy"
          @click="emit('update', item.pluginId)"
        >
          {{ t("plugins.update", { version: derived.actions.update.to }) }}
        </NButton>
        <NButton
          v-if="derived.actions.toggle"
          size="small"
          quaternary
          :loading="busyAction === 'toggle'"
          :disabled="busy"
          @click="emit('toggle', item.pluginId, derived.actions.toggle === 'enable')"
        >
          {{ t(derived.actions.toggle === "enable" ? "plugins.enable" : "plugins.disable") }}
        </NButton>
        <NButton
          v-if="derived.actions.uninstall"
          size="small"
          quaternary
          type="error"
          :loading="busyAction === 'uninstall'"
          :disabled="busy"
          @click="emit('uninstall', item.pluginId)"
        >
          {{ t("plugins.uninstall") }}
        </NButton>
      </NFlex>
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

.plugin-row-actions {
  justify-content: flex-end;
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
