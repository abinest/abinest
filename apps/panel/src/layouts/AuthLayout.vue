<script setup lang="ts">
import { NFlex, NLayout, NLayoutContent, NLayoutHeader, NText } from "naive-ui";

import AppName from "@/components/layout/AppName.vue";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
</script>

<template>
  <NLayout position="absolute">
    <NLayoutHeader bordered>
      <NFlex class="auth-header" align="center" justify="space-between" :wrap="false">
        <NText class="layout-brand" strong><AppName /></NText>
        <NFlex class="layout-switchers" align="center" :wrap="false">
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
.layout-brand {
  display: flex;
  min-width: 0;
}

.layout-switchers {
  flex: none;
}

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
