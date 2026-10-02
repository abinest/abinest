<script setup lang="ts">
import { useI18n } from "vue-i18n";

import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";

const { t } = useI18n();
</script>

<template>
  <div class="bg-background text-foreground relative flex min-h-full flex-col">
    <header class="flex items-center justify-between px-6 py-4">
      <span class="text-lg font-semibold tracking-tight">{{ t("common.appName") }}</span>
      <div class="flex items-center gap-2">
        <LocaleSwitcher />
        <ThemeToggle />
      </div>
    </header>

    <main class="flex flex-1 items-center justify-center px-4 pb-16">
      <div class="w-full max-w-md">
        <RouterView />
      </div>
    </main>
  </div>
</template>
