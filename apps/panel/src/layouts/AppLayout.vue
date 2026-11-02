<script setup lang="ts">
import { MenuIcon } from "@lucide/vue";
import { useQueryClient } from "@tanstack/vue-query";
import { useMediaQuery } from "@vueuse/core";
import {
  NButton,
  NCard,
  NDrawer,
  NDrawerContent,
  NIcon,
  NInput,
  NLayout,
  NLayoutContent,
  NLayoutSider,
  NModal,
  type InputInst,
} from "naive-ui";
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RouterView, useRoute, type RouteLocationNormalizedLoaded } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import AppDirectory from "@/components/layout/AppDirectory.vue";
import {
  DIRECTORY_SIDEBAR_MAX_WIDTH,
  DIRECTORY_SIDEBAR_MIN_WIDTH,
  useDirectorySidebarWidth,
} from "@/composables/useDirectorySidebarWidth";
import { useRealtimeRooms } from "@/composables/useRealtimeRooms";
import { useShellSearch } from "@/composables/useShellSearch";
import { isRoomRouteName } from "@/router";

const { t } = useI18n();
const route = useRoute();
const isWide = useMediaQuery("(min-width: 1024px)");
const drawerOpen = ref(false);
const queryClient = useQueryClient();
const { width: sidebarWidth, startResize, resetWidth } = useDirectorySidebarWidth();
const { open: searchOpen } = useShellSearch();
const searchText = ref("");
const searchField = ref<InputInst | null>(null);
useRealtimeRooms();

function roomViewKey(viewRoute: RouteLocationNormalizedLoaded): string | undefined {
  return isRoomRouteName(viewRoute.name) ? String(viewRoute.params.roomId) : undefined;
}

const isRoomView = computed(() => isRoomRouteName(route.name));

const layoutContentClass = computed(() =>
  isRoomView.value ? "app-layout-content app-layout-content--fill" : "app-layout-content",
);

function isEditableShortcutTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  return target.closest("input, textarea, [contenteditable='true']") instanceof HTMLElement;
}

function onSearchKeydown(event: KeyboardEvent): void {
  if (event.repeat || event.code !== "KeyK" || event.altKey || event.shiftKey) {
    return;
  }
  if (!event.metaKey && !event.ctrlKey) {
    return;
  }
  if (!searchOpen.value && isEditableShortcutTarget(event.target)) {
    return;
  }
  event.preventDefault();
  searchOpen.value = !searchOpen.value;
}

function focusSearch(): void {
  void nextTick(() => {
    searchField.value?.focus();
  });
}

function closeDrawer(): void {
  drawerOpen.value = false;
}

function openDrawer(): void {
  drawerOpen.value = true;
}

onMounted(() => {
  globalThis.addEventListener("keydown", onSearchKeydown, true);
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

onUnmounted(() => {
  globalThis.removeEventListener("keydown", onSearchKeydown, true);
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
    <NLayout class="app-layout-main" :class="{ 'app-layout-main--fill': isRoomView }">
      <div v-if="!isWide" class="app-layout-opener">
        <NButton quaternary :aria-label="t('nav.directory')" @click="openDrawer">
          <template #icon>
            <NIcon>
              <MenuIcon />
            </NIcon>
          </template>
        </NButton>
      </div>
      <NLayoutContent :content-class="layoutContentClass">
        <RouterView v-slot="{ Component, route: viewRoute }">
          <component :is="Component" :key="roomViewKey(viewRoute)" />
        </RouterView>
      </NLayoutContent>
    </NLayout>
  </NLayout>

  <NModal v-model:show="searchOpen" @after-enter="focusSearch">
    <NCard class="shell-search-card" :bordered="false" size="small">
      <!-- Local only. Typing must not filter, navigate, or send a request. -->
      <NInput
        ref="searchField"
        v-model:value="searchText"
        :placeholder="t('nav.search')"
        clearable
      />
    </NCard>
  </NModal>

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

.app-layout-main--fill {
  min-height: 0;
  overflow: hidden;
}

.app-layout-main--fill :deep(.n-layout-scroll-container) {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.app-layout-main--fill :deep(.n-layout-content) {
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
}

.app-layout-opener {
  flex: 0 0 auto;
  padding: 4px 8px 0;
}

.shell-search-card {
  width: min(520px, calc(100vw - 32px));
}

:deep(.app-layout-content) {
  padding: 24px;
}

:deep(.app-layout-content--fill) {
  box-sizing: border-box;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

:deep(.app-layout-content--fill) > * {
  flex: 1 1 auto;
  min-height: 0;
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
