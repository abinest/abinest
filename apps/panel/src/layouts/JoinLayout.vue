<script setup lang="ts">
import { NFlex, NLayout, NLayoutContent, NLayoutHeader, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";

const { t } = useI18n();
</script>

<template>
  <NLayout position="absolute">
    <NLayoutHeader bordered>
      <NFlex align="center" justify="space-between" style="height: 64px; padding: 0 24px">
        <NText strong>{{ t("common.appName") }}</NText>
        <NFlex align="center">
          <LocaleSwitcher />
          <ThemeToggle />
        </NFlex>
      </NFlex>
    </NLayoutHeader>
    <NLayoutContent
      content-style="display: flex; align-items: center; justify-content: center; padding: 48px 16px"
    >
      <div style="width: 100%; max-width: 26rem">
        <RouterView />
      </div>
    </NLayoutContent>
  </NLayout>
</template>
