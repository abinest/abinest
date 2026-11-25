<script setup lang="ts">
import { NButton, NButtonGroup } from "naive-ui";
import { useI18n } from "vue-i18n";

import { SUPPORTED_LOCALES, setLocale, type AppLocale } from "@/plugins/i18n";

const { locale } = useI18n();

function selectLocale(value: AppLocale): void {
  setLocale(value);
}
</script>

<template>
  <NButtonGroup>
    <NButton
      v-for="value in SUPPORTED_LOCALES"
      :key="value"
      :type="locale === value ? 'primary' : 'default'"
      :aria-label="value.toUpperCase()"
      size="small"
      @click="selectLocale(value)"
    >
      {{ value.toUpperCase() }}
    </NButton>
  </NButtonGroup>
</template>
