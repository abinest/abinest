<script setup lang="ts">
import { MoonIcon, SunIcon } from "@lucide/vue";
import { NButton, NIcon } from "naive-ui";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useThemeStore } from "@/stores/theme.store";

const { t } = useI18n();
const theme = useThemeStore();
const { isDark } = storeToRefs(theme);
</script>

<template>
  <NButton quaternary :aria-label="t('theme.toggle')" @click="theme.toggle()">
    <template #icon>
      <NIcon>
        <SunIcon v-if="isDark" />
        <MoonIcon v-else />
      </NIcon>
    </template>
  </NButton>
</template>
