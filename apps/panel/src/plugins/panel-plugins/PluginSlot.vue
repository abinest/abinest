<script setup lang="ts">
import PluginBoundary from "./PluginBoundary";

import type { PanelSlotId } from "@abinest/plugin-sdk-panel";

import { panelSlots } from "@/lib/panel-plugin-registry";

defineProps<{
  name: PanelSlotId;
  props: Record<string, unknown>;
}>();
</script>

<template>
  <PluginBoundary
    v-for="entry in panelSlots.entriesFor(name)"
    :key="entry.pluginId"
    :plugin-id="entry.pluginId"
    :component="entry.component"
    :ctx="entry.ctx"
    :component-props="props"
  />
</template>
