<script setup lang="ts">
import { PuzzleIcon } from "@lucide/vue";
import { NEmpty, NIcon } from "naive-ui";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
</script>

<template>
  <NEmpty class="plugin-unavailable" :description="t('rooms.pluginUnavailable')">
    <template #icon>
      <NIcon>
        <PuzzleIcon />
      </NIcon>
    </template>
  </NEmpty>
</template>

<style scoped>
.plugin-unavailable {
  margin: auto;
}
</style>
