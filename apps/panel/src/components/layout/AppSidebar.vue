<script setup lang="ts">
import { HomeIcon } from "@lucide/vue";
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { cn } from "@/lib/utils";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();

const items = computed(() => [
  {
    name: "dashboard" as const,
    label: t("nav.dashboard"),
    icon: HomeIcon as Component,
  },
]);

function isActive(name: string): boolean {
  return route.name === name;
}
</script>

<template>
  <aside class="bg-background flex flex-col border-r">
    <div class="flex h-14 items-center px-5">
      <span class="text-base font-semibold tracking-tight">{{ t("common.appName") }}</span>
    </div>

    <nav class="flex-1 space-y-1 px-3 py-2">
      <RouterLink
        v-for="item in items"
        :key="item.name"
        :to="{ name: item.name }"
        :class="
          cn(
            'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
            isActive(item.name)
              ? 'bg-muted text-foreground font-medium'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )
        "
        @click="emit('navigate')"
      >
        <component :is="item.icon" class="size-4 shrink-0" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>
  </aside>
</template>
