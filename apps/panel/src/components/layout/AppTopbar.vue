<script setup lang="ts">
import { MenuIcon } from "@lucide/vue";
import { NButton, NFlex, NLayoutHeader, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import NotificationBell from "@/components/layout/NotificationBell.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
import UserMenu from "@/components/layout/UserMenu.vue";

defineProps<{ showMenuButton: boolean }>();

const emit = defineEmits<{ toggleSidebar: [] }>();

const { t } = useI18n();
</script>

<template>
  <NLayoutHeader bordered>
    <NFlex align="center" justify="space-between" style="height: 56px; padding: 0 16px">
      <NFlex align="center">
        <NButton
          v-if="showMenuButton"
          quaternary
          :aria-label="t('nav.dashboard')"
          @click="emit('toggleSidebar')"
        >
          <MenuIcon :size="18" />
        </NButton>
        <NText depth="3">{{ t("common.appName") }}</NText>
      </NFlex>
      <NFlex align="center">
        <LocaleSwitcher />
        <ThemeToggle />
        <NotificationBell />
        <UserMenu />
      </NFlex>
    </NFlex>
  </NLayoutHeader>
</template>
