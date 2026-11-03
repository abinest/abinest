<script setup lang="ts">
import { NText } from "naive-ui";

defineProps<{
  authorLabel: string;
  preview: string;
}>();

const emit = defineEmits<{ activate: [] }>();
</script>

<template>
  <button type="button" class="message-quote-bar" @click="emit('activate')">
    <span class="message-quote-bar__accent" aria-hidden="true" />
    <span class="message-quote-bar__copy">
      <NText class="message-quote-bar__author" strong>{{ authorLabel }}</NText>
      <NText depth="3" class="message-quote-bar__preview">{{ preview }}</NText>
    </span>
  </button>
</template>

<style scoped>
.message-quote-bar {
  display: flex;
  align-items: stretch;
  gap: 8px;
  width: 100%;
  max-width: 100%;
  margin: 0;
  padding: 4px 8px 4px 0;
  border: 0;
  border-radius: 6px;
  background: color-mix(in srgb, var(--n-text-color-3, currentColor) 8%, transparent);
  text-align: start;
  cursor: pointer;
}

.message-quote-bar:hover {
  background: color-mix(in srgb, var(--primary-color) 10%, transparent);
}

.message-quote-bar__accent {
  flex-shrink: 0;
  width: 3px;
  border-radius: 0 2px 2px 0;
}

.message-quote-bar__copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.message-quote-bar__author,
.message-quote-bar__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.3;
}
</style>
