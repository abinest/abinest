<script setup lang="ts">
import { ClockIcon, FolderKanbanIcon, HomeIcon, UsersIcon } from "@lucide/vue";
import { type MenuOption, NMenu } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { user } = storeToRefs(useAuthStore());

function renderIcon(icon: Component) {
  return () => h(icon, { size: 18 });
}

const options = computed<MenuOption[]>(() => {
  const next: MenuOption[] = [
    {
      key: "dashboard",
      label: t("nav.dashboard"),
      icon: renderIcon(HomeIcon),
    },
    {
      key: "projects",
      label: t("nav.projects"),
      icon: renderIcon(FolderKanbanIcon),
    },
    {
      key: "time",
      label: t("nav.time"),
      icon: renderIcon(ClockIcon),
    },
  ];

  if (user.value?.role === "ADMIN") {
    next.push({
      key: "users",
      label: t("nav.users"),
      icon: renderIcon(UsersIcon),
    });
  }

  return next;
});

const activeKey = computed(() => {
  if (route.name === "users" || route.name === "user-detail") {
    return "users";
  }
  if (route.name === "time") {
    return "time";
  }
  if (
    route.name === "projects" ||
    route.name === "project-create" ||
    route.name === "project-detail" ||
    route.name === "project-members"
  ) {
    return "projects";
  }
  if (route.name === "dashboard") {
    return "dashboard";
  }
  return null;
});

function onSelect(key: string): void {
  void router.push({ name: key });
  emit("navigate");
}
</script>

<template>
  <NMenu :value="activeKey" :options="options" @update:value="onSelect" />
</template>
