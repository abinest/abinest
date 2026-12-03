<script setup lang="ts">
import { UsersIcon } from "@lucide/vue";
import { NAvatar, NIcon } from "naive-ui";

defineProps<{ size: number }>();
</script>

<template>
  <NAvatar class="call-group-face" round :size="size" aria-hidden="true">
    <NIcon :size="Math.round(size * 0.55)"><UsersIcon /></NIcon>
  </NAvatar>
</template>

<style scoped>
.call-group-face {
  flex-shrink: 0;
}
</style>
