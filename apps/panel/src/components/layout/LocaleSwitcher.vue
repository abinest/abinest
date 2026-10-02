<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SUPPORTED_LOCALES, setLocale, type AppLocale } from "@/plugins/i18n";

const { locale } = useI18n();

const model = computed({
  get: () => locale.value as AppLocale,
  set: (value: string) => {
    if (SUPPORTED_LOCALES.includes(value as AppLocale)) {
      setLocale(value as AppLocale);
    }
  },
});
</script>

<template>
  <ToggleGroup v-model="model" type="single" size="sm" variant="outline">
    <ToggleGroupItem
      v-for="value in SUPPORTED_LOCALES"
      :key="value"
      :value="value"
      :aria-label="value.toUpperCase()"
    >
      {{ value.toUpperCase() }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
