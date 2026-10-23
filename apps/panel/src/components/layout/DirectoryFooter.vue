<script setup lang="ts">
import { ClockIcon, FolderKanbanIcon, LayoutGridIcon, UsersIcon } from "@lucide/vue";
import { type DropdownOption, NButton, NDropdown, NFlex } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import UserMenu from "@/components/layout/UserMenu.vue";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { user } = storeToRefs(useAuthStore());

type MenuKey = "pages" | "admin" | "account";

const openKey = ref<MenuKey | null>(null);

const pagesOptions = computed<DropdownOption[]>(() => [
  {
    key: "projects",
    label: t("nav.projects"),
    icon: () => h(FolderKanbanIcon, { size: 16 }),
  },
  {
    key: "time",
    label: t("nav.time"),
    icon: () => h(ClockIcon, { size: 16 }),
  },
]);

const adminOptions = computed<DropdownOption[]>(() => [
  {
    key: "users",
    label: t("nav.users"),
    icon: () => h(UsersIcon, { size: 16 }),
  },
]);

const pagesSelected = computed(
  () =>
    route.name === "projects" ||
    route.name === "project-create" ||
    route.name === "project-detail" ||
    route.name === "project-members" ||
    route.name === "time",
);

const adminSelected = computed(() => route.name === "users" || route.name === "user-detail");

function setOpen(key: MenuKey, open: boolean): void {
  openKey.value = open ? key : openKey.value === key ? null : openKey.value;
}

function onSelect(key: string): void {
  openKey.value = null;
  void router.push({ name: key });
  emit("navigate");
}
</script>

<template>
  <NFlex class="directory-footer" align="center" justify="space-between" :wrap="false">
    <NFlex align="center" :size="4" :wrap="false">
      <NDropdown
        trigger="click"
        placement="top-start"
        :show="openKey === 'pages'"
        :options="pagesOptions"
        @update:show="(open) => setOpen('pages', open)"
        @select="onSelect"
      >
        <NButton
          quaternary
          :type="pagesSelected ? 'primary' : 'default'"
          :aria-label="t('nav.pages')"
        >
          <LayoutGridIcon :size="18" />
        </NButton>
      </NDropdown>
      <NDropdown
        v-if="user?.role === 'ADMIN'"
        trigger="click"
        placement="top-start"
        :show="openKey === 'admin'"
        :options="adminOptions"
        @update:show="(open) => setOpen('admin', open)"
        @select="onSelect"
      >
        <NButton
          quaternary
          :type="adminSelected ? 'primary' : 'default'"
          :aria-label="t('nav.admin')"
        >
          <UsersIcon :size="18" />
        </NButton>
      </NDropdown>
    </NFlex>
    <UserMenu
      :show="openKey === 'account'"
      @update:show="(open) => setOpen('account', open)"
      @navigate="emit('navigate')"
    />
  </NFlex>
</template>

<style scoped>
.directory-footer {
  padding: 8px 12px;
  border-top: 1px solid var(--n-border-color);
}
</style>
