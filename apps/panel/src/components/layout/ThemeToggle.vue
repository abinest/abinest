<script setup lang="ts">
import { MoonIcon, SunIcon } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import Button from "@/components/ui/button/Button.vue";
import { useThemeStore } from "@/stores/theme.store";

const { t } = useI18n();
const theme = useThemeStore();
const { isDark } = storeToRefs(theme);
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    size="icon"
    :aria-label="t('theme.toggle')"
    @click="theme.toggle()"
  >
    <SunIcon v-if="isDark" />
    <MoonIcon v-else />
  </Button>
</template>
