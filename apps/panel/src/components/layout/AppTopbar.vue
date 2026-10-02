<script setup lang="ts">
import { MenuIcon } from "@lucide/vue";
import { useI18n } from "vue-i18n";

import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
import UserMenu from "@/components/layout/UserMenu.vue";
import Button from "@/components/ui/button/Button.vue";

const emit = defineEmits<{ toggleSidebar: [] }>();

const { t } = useI18n();
</script>

<template>
  <header class="bg-background flex h-14 items-center justify-between gap-3 border-b px-3 sm:px-4">
    <div class="flex min-w-0 items-center gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="lg:hidden"
        :aria-label="t('nav.dashboard')"
        @click="emit('toggleSidebar')"
      >
        <MenuIcon />
      </Button>
      <span class="text-muted-foreground hidden truncate text-sm sm:inline">
        {{ t("common.appName") }}
      </span>
    </div>

    <div class="flex items-center gap-1 sm:gap-2">
      <LocaleSwitcher />
      <ThemeToggle />
      <UserMenu />
    </div>
  </header>
</template>
