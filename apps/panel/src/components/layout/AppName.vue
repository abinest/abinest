<script setup lang="ts">
import { usePublicSettings } from "@/composables/usePublicSettings";

const { appName } = usePublicSettings();
</script>

<template>
  <span class="app-name" :title="appName">{{ appName }}</span>
</template>

<style scoped>
.app-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
