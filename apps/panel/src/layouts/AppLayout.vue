<script setup lang="ts">
import { ref } from "vue";

import AppSidebar from "@/components/layout/AppSidebar.vue";
import AppTopbar from "@/components/layout/AppTopbar.vue";

const sidebarOpen = ref(false);

function closeSidebar(): void {
  sidebarOpen.value = false;
}

function toggleSidebar(): void {
  sidebarOpen.value = !sidebarOpen.value;
}
</script>

<template>
  <div class="bg-background text-foreground flex min-h-full">
    <!-- Mobile overlay -->
    <div
      v-if="sidebarOpen"
      class="fixed inset-0 z-30 bg-black/40 lg:hidden"
      @click="closeSidebar"
    />

    <app-sidebar
      class="fixed inset-y-0 left-0 z-40 w-64 -translate-x-full transition-transform lg:static lg:translate-x-0"
      :class="{ 'translate-x-0': sidebarOpen }"
      @navigate="closeSidebar"
    />

    <div class="flex min-w-0 flex-1 flex-col">
      <app-topbar @toggle-sidebar="toggleSidebar" />
      <main class="flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <RouterView />
      </main>
    </div>
  </div>
</template>
