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
      <NFlex class="auth-header" align="center" justify="space-between">
        <NText strong>{{ t("common.appName") }}</NText>
        <NFlex align="center">
          <LocaleSwitcher />
          <ThemeToggle />
        </NFlex>
      </NFlex>
    </NLayoutHeader>
    <NLayoutContent content-class="auth-content">
      <div class="auth-view">
        <RouterView />
      </div>
    </NLayoutContent>
  </NLayout>
</template>

<style scoped>
.auth-header {
  padding: 16px 24px;
}

:deep(.auth-content) {
  display: flex;
  justify-content: center;
  padding: 24px 16px 64px;
}

.auth-view {
  width: 100%;
  max-width: 28rem;
}
</style>
