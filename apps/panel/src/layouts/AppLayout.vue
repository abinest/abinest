<script setup lang="ts">
import { useQueryClient } from "@tanstack/vue-query";
import { useMediaQuery } from "@vueuse/core";
import { NDrawer, NDrawerContent, NLayout, NLayoutContent, NLayoutSider } from "naive-ui";
import { onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterView } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import AppDirectory from "@/components/layout/AppDirectory.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";
import {
  DIRECTORY_SIDEBAR_MAX_WIDTH,
  DIRECTORY_SIDEBAR_MIN_WIDTH,
  useDirectorySidebarWidth,
} from "@/composables/useDirectorySidebarWidth";
import { useRealtimeRooms } from "@/composables/useRealtimeRooms";

const { t } = useI18n();
const isWide = useMediaQuery("(min-width: 1024px)");
const drawerOpen = ref(false);
const queryClient = useQueryClient();
const { width: sidebarWidth, startResize, resetWidth } = useDirectorySidebarWidth();
useRealtimeRooms();

function closeDrawer(): void {
  drawerOpen.value = false;
}

function openDrawer(): void {
  drawerOpen.value = true;
}

onMounted(() => {
  void queryClient.prefetchInfiniteQuery({
    queryKey: queryKeys.projects.list,
    queryFn: ({ pageParam }) => projectsApi.list({ limit: 20, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
  });
});

watch(isWide, (wide) => {
  if (wide) {
    drawerOpen.value = false;
  }
});
</script>

<template>
  <NLayout position="absolute" :has-sider="isWide">
    <NLayoutSider v-if="isWide" class="app-directory-layout-sider" bordered :width="sidebarWidth">
      <div class="app-directory-sider">
        <AppDirectory />
        <div
          class="app-directory-resize"
          role="separator"
          aria-orientation="vertical"
          :aria-valuenow="sidebarWidth"
          :aria-valuemin="DIRECTORY_SIDEBAR_MIN_WIDTH"
          :aria-valuemax="DIRECTORY_SIDEBAR_MAX_WIDTH"
          :title="t('directory.resize')"
          @pointerdown="startResize"
          @dblclick="resetWidth"
        />
      </div>
    </NLayoutSider>
    <NLayout class="app-layout-main">
      <AppTopbar :show-menu-button="!isWide" @toggle-sidebar="openDrawer" />
      <NLayoutContent content-class="app-layout-content">
        <RouterView />
      </NLayoutContent>
    </NLayout>
  </NLayout>

  <NDrawer v-if="!isWide" v-model:show="drawerOpen" placement="left" :width="sidebarWidth">
    <NDrawerContent body-content-class="app-directory-drawer-content">
      <AppDirectory @navigate="closeDrawer" />
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
.app-directory-layout-sider {
  transition: none;
}

.app-directory-sider {
  position: relative;
  height: 100%;
  overflow: hidden;
}

.app-directory-resize {
  position: absolute;
  top: 0;
  right: -3px;
  z-index: 2;
  width: 6px;
  height: 100%;
  cursor: col-resize;
  touch-action: none;
}

.app-directory-resize:hover,
.app-directory-resize:focus-visible {
  background: var(--primary-color);
  opacity: 0.35;
}

.app-layout-main {
  height: 100%;
}

:deep(.app-layout-content) {
  padding: 24px;
}

:deep(.app-directory-drawer-content) {
  padding: 0;
}
</style>

<style>
body.is-directory-resizing {
  cursor: col-resize;
  user-select: none;
}

body.is-directory-resizing iframe {
  pointer-events: none;
}
</style>
