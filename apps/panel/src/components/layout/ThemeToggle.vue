<script setup lang="ts">
import { MoonIcon, SunIcon } from "@lucide/vue";
import { NButton } from "naive-ui";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { useThemeStore } from "@/stores/theme.store";

const { t } = useI18n();
const theme = useThemeStore();
const { isDark } = storeToRefs(theme);
</script>

<template>
  <NButton quaternary :aria-label="t('theme.toggle')" @click="theme.toggle()">
    <SunIcon v-if="isDark" :size="18" />
    <MoonIcon v-else :size="18" />
  </NButton>
</template>
