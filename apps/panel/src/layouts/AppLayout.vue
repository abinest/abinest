<script setup lang="ts">
import { useQueryClient } from "@tanstack/vue-query";
import { useMediaQuery } from "@vueuse/core";
import { NDrawer, NDrawerContent, NLayout, NLayoutContent, NLayoutSider } from "naive-ui";
import { onMounted, ref, watch } from "vue";
import { RouterView } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import AppDirectory from "@/components/layout/AppDirectory.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";
import { useRealtimeRooms } from "@/composables/useRealtimeRooms";

const isWide = useMediaQuery("(min-width: 1024px)");
const drawerOpen = ref(false);
const queryClient = useQueryClient();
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
    <NLayoutSider v-if="isWide" bordered :width="240">
      <AppDirectory />
    </NLayoutSider>
    <NLayout class="app-layout-main">
      <AppTopbar :show-menu-button="!isWide" @toggle-sidebar="openDrawer" />
      <NLayoutContent content-class="app-layout-content">
        <RouterView />
      </NLayoutContent>
    </NLayout>
  </NLayout>

  <NDrawer v-if="!isWide" v-model:show="drawerOpen" placement="left" :width="240">
    <NDrawerContent body-content-class="app-directory-drawer-content">
      <AppDirectory @navigate="closeDrawer" />
    </NDrawerContent>
  </NDrawer>
</template>

<style scoped>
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
