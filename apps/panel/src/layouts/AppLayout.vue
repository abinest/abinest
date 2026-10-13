<script setup lang="ts">
import { useQueryClient } from "@tanstack/vue-query";
import { useMediaQuery } from "@vueuse/core";
import { NDrawer, NDrawerContent, NLayout, NLayoutContent, NLayoutSider } from "naive-ui";
import { onMounted, ref, watch } from "vue";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import AppSidebar from "@/components/layout/AppSidebar.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";

const isWide = useMediaQuery("(min-width: 1024px)");
const drawerOpen = ref(false);
const queryClient = useQueryClient();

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
      <AppSidebar />
    </NLayoutSider>
    <NLayout style="height: 100%">
      <AppTopbar :show-menu-button="!isWide" @toggle-sidebar="openDrawer" />
      <NLayoutContent content-style="padding: 24px">
        <RouterView />
      </NLayoutContent>
    </NLayout>
  </NLayout>

  <NDrawer v-if="!isWide" v-model:show="drawerOpen" placement="left" :width="240">
    <NDrawerContent body-content-style="padding: 0">
      <AppSidebar @navigate="closeDrawer" />
    </NDrawerContent>
  </NDrawer>
</template>
