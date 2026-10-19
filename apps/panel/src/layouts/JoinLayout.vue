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
      <NFlex class="join-header" align="center" justify="space-between">
        <NText strong>{{ t("common.appName") }}</NText>
        <NFlex align="center">
          <LocaleSwitcher />
          <ThemeToggle />
        </NFlex>
      </NFlex>
    </NLayoutHeader>
    <NLayoutContent content-class="join-content">
      <div class="join-view">
        <RouterView />
      </div>
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.join-header {
  height: 64px;
  padding: 0 24px;
}

:deep(.join-content) {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 16px;
}

.join-view {
  width: 100%;
  max-width: 26rem;
}
</style>
