<script setup lang="ts">
import { VueQueryDevtools } from "@tanstack/vue-query-devtools";
import {
  darkTheme,
  dateEnUS,
  dateTrTR,
  enUS,
  NConfigProvider,
  NDialogProvider,
  NGlobalStyle,
  NMessageProvider,
  trTR,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, watchEffect } from "vue";
import { useI18n } from "vue-i18n";

import { useAccountAppearance } from "@/composables/useAccountAppearance";
import { useEmailVerificationRedirect } from "@/composables/useEmailVerificationRedirect";
import { usePasswordExpiryRedirect } from "@/composables/usePasswordExpiryRedirect";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useThemeStore } from "@/stores/theme.store";

const { locale } = useI18n();
const { isDark } = storeToRefs(useThemeStore());
useAccountAppearance();
usePasswordExpiryRedirect();
useEmailVerificationRedirect();

const { appName } = usePublicSettings();
watchEffect(() => {
  document.title = appName.value;
});

const theme = computed(() => (isDark.value ? darkTheme : undefined));
const naiveLocale = computed(() => (locale.value === "tr" ? trTR : enUS));
const naiveDateLocale = computed(() => (locale.value === "tr" ? dateTrTR : dateEnUS));
</script>

<template>
  <NConfigProvider
    :theme="theme"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
    class="app-provider"
  >
    <NGlobalStyle />
    <NMessageProvider>
      <NDialogProvider>
        <RouterView />
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
  <VueQueryDevtools />
</template>

<style scoped>
.app-provider {
  position: relative;
  height: 100%;
}
</style>
