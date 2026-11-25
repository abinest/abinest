<script setup lang="ts">
import { NFlex, NH1, NText } from "naive-ui";

defineProps<{
  title: string;
  description?: string;
}>();
</script>

<template>
  <NFlex vertical :size="4">
    <slot name="leading" />
    <NH1 class="page-title">{{ title }}</NH1>
    <NText v-if="description" depth="3">{{ description }}</NText>
  </NFlex>
</template>

<style scoped>
.page-title {
  margin: 0;
  font-size: 1.5rem;
  line-height: 1.25;
}
</style>
