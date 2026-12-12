<script setup lang="ts">
import { NButton, NFlex } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { type DerivedPluginState, type PluginAction } from "@/lib/plugin-state";

const props = defineProps<{
  pluginId: string;
  actions: DerivedPluginState["actions"];
  busyAction: PluginAction | null;
}>();

const emit = defineEmits<{
  install: [pluginId: string];
  update: [pluginId: string];
  toggle: [pluginId: string, enabled: boolean];
  uninstall: [pluginId: string];
}>();

const { t } = useI18n();

const busy = computed(() => props.busyAction !== null);
</script>

<template>
  <NFlex class="plugin-actions" align="center" :size="8" :wrap="true">
    <NButton
      v-if="actions.install"
      type="primary"
      size="small"
      :loading="busyAction === 'install'"
      :disabled="busy"
      @click="emit('install', pluginId)"
    >
      {{ t("plugins.install") }}
    </NButton>
    <NButton
      v-if="actions.update"
      type="primary"
      size="small"
      :loading="busyAction === 'update'"
      :disabled="busy"
      @click="emit('update', pluginId)"
    >
      {{ t("plugins.update", { version: actions.update.to }) }}
    </NButton>
    <NButton
      v-if="actions.toggle"
      size="small"
      quaternary
      :loading="busyAction === 'toggle'"
      :disabled="busy"
      @click="emit('toggle', pluginId, actions.toggle === 'enable')"
    >
      {{ t(actions.toggle === "enable" ? "plugins.enable" : "plugins.disable") }}
    </NButton>
    <NButton
      v-if="actions.uninstall"
      size="small"
      quaternary
      type="error"
      :loading="busyAction === 'uninstall'"
      :disabled="busy"
      @click="emit('uninstall', pluginId)"
    >
      {{ t("plugins.uninstall") }}
    </NButton>
  </NFlex>
</template>

<style scoped>
.plugin-actions {
  justify-content: flex-end;
}
</style>
