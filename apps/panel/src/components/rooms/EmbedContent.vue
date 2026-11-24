<script setup lang="ts">
import { type MessageEmbed } from "@abinest/contracts";
import { NTag } from "naive-ui";
import { computed, h } from "vue";

import { embedData } from "@/lib/embed-data-store";
import { panelSlots } from "@/lib/panel-plugin-registry";
import PluginBoundary from "@/plugins/panel-plugins/PluginBoundary";

const props = defineProps<{
  embed: MessageEmbed;
  roomId: string;
}>();

const renderer = computed(() => panelSlots.rendererFor(props.embed.pluginId, props.embed.kind));

// Read here, not in the message body, so a new `data` patches the card instead of remounting it.
const rendererProps = computed(() => ({
  embedId: props.embed.id,
  roomId: props.roomId,
  kind: props.embed.kind,
  embedRef: props.embed.ref,
  data: embedData.dataFor(props.embed.id),
}));

const label = computed(() => `[${props.embed.kind}]`);

function chip() {
  return h(NTag, { size: "small", round: true, bordered: false }, { default: () => label.value });
}
</script>

<template>
  <PluginBoundary
    v-if="renderer"
    :plugin-id="renderer.pluginId"
    :component="renderer.renderer.component"
    :ctx="renderer.ctx"
    :component-props="rendererProps"
    :fallback="chip"
  />
  <NTag v-else size="small" round :bordered="false">{{ label }}</NTag>
</template>
