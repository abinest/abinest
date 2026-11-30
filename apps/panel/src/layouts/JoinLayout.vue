<script setup lang="ts">
import { NFlex, NLayout, NLayoutContent, NLayoutHeader, NText } from "naive-ui";

import AppName from "@/components/layout/AppName.vue";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
</script>

<template>
  <NLayout position="absolute">
    <NLayoutHeader bordered>
      <NFlex class="join-header" align="center" justify="space-between" :wrap="false">
        <NText class="layout-brand" strong><AppName /></NText>
        <NFlex class="layout-switchers" align="center" :wrap="false">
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
.layout-brand {
  display: flex;
  min-width: 0;
}

.layout-switchers {
  flex: none;
}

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
