<script setup lang="ts">
import { SearchIcon } from "@lucide/vue";
import { NButton, NIcon } from "naive-ui";
import { useI18n } from "vue-i18n";

import { useShellSearch } from "@/composables/useShellSearch";

const { t } = useI18n();
const { toggle } = useShellSearch();
</script>

<template>
  <NButton quaternary :aria-label="t('nav.search')" @click="toggle">
    <template #icon>
      <NIcon>
        <SearchIcon />
      </NIcon>
    </template>
  </NButton>
</template>
