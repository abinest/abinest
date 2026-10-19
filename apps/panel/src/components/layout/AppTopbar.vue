<script setup lang="ts">
import { MenuIcon } from "@lucide/vue";
import { NButton, NFlex, NLayoutHeader } from "naive-ui";
import { useI18n } from "vue-i18n";

import DirectorySearch from "@/components/layout/DirectorySearch.vue";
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
    <NFlex class="topbar" align="center">
      <div class="topbar-side">
        <NButton
          v-if="showMenuButton"
          quaternary
          :aria-label="t('nav.directory')"
          @click="emit('toggleSidebar')"
        >
          <MenuIcon :size="18" />
        </NButton>
      </div>
      <DirectorySearch />
      <NFlex class="topbar-side" align="center" justify="end">
        <LocaleSwitcher />
        <ThemeToggle />
        <NotificationBell />
        <UserMenu />
      </NFlex>
    </NFlex>
  </NLayoutHeader>
</template>

<style scoped>
.topbar {
  height: 56px;
  padding: 0 16px;
}

.topbar-side {
  flex: 1;
}
</style>
