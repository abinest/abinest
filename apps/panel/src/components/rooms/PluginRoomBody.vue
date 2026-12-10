<script setup lang="ts">
import { type RoomPlugin } from "@abinest/contracts";
import { type PanelRoomQuery } from "@abinest/plugin-sdk-panel";
import { NSkeleton } from "naive-ui";
import { computed, h, ref } from "vue";

import PluginUnavailable from "@/components/rooms/PluginUnavailable.vue";
import { panelSlots } from "@/lib/panel-plugin-registry";
import { loadPanelPluginsOnce } from "@/plugins/panel-plugins/host";
import PluginBoundary from "@/plugins/panel-plugins/PluginBoundary";

const props = defineProps<{
  roomId: string;
  plugin: RoomPlugin;
  archived: boolean;
  query: PanelRoomQuery;
}>();

const entry = computed(() => panelSlots.roomRendererFor(props.plugin.id, props.plugin.type));

// Opening the room by URL can beat the plugin load; "unavailable" must not flash meanwhile.
const loaded = ref(false);
void loadPanelPluginsOnce().then(() => {
  loaded.value = true;
});

const fallback = () => h(PluginUnavailable);
</script>

<template>
  <div class="plugin-room-body">
    <!-- Keyed by room: a plugin component may read roomId once, and a failure must not follow. -->
    <PluginBoundary
      v-if="entry"
      :key="roomId"
      :plugin-id="entry.pluginId"
      :component="entry.renderer.component"
      :ctx="entry.ctx"
      :component-props="{ roomId, roomType: plugin.type, archived, query }"
      :fallback="fallback"
    />
    <NSkeleton v-else-if="!loaded" text :repeat="3" />
    <PluginUnavailable v-else />
  </div>
</template>

<style scoped>
.plugin-room-body {
  display: flex;
  flex-direction: column;
  overflow: auto;
}
</style>
