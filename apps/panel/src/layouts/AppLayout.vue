<script setup lang="ts">
import { useMediaQuery } from "@vueuse/core";
import { NDrawer, NDrawerContent, NLayout, NLayoutContent, NLayoutSider } from "naive-ui";
import { ref, watch } from "vue";

import AppSidebar from "@/components/layout/AppSidebar.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";

const isWide = useMediaQuery("(min-width: 1024px)");
const drawerOpen = ref(false);

function closeDrawer(): void {
  drawerOpen.value = false;
}

function openDrawer(): void {
  drawerOpen.value = true;
}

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
