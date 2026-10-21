<script setup lang="ts">
import { computed } from "vue";

import { renderMessageMarkdown } from "@/components/rooms/renderMessageMarkdown";

const props = defineProps<{ body: string }>();

const html = computed(() => renderMessageMarkdown(props.body));
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- renderMessageMarkdown sanitizes this HTML. -->
  <div v-if="html" class="message-markdown" v-html="html"></div>
</template>

<style scoped>
.message-markdown {
  min-width: 0;
  overflow-wrap: anywhere;
}

.message-markdown :deep(p) {
  margin: 0;
}

.message-markdown :deep(ul),
.message-markdown :deep(ol) {
  margin: 0;
  padding-left: 1.25rem;
}

.message-markdown :deep(a) {
  color: inherit;
}
</style>
