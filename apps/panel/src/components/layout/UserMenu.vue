<script setup lang="ts">
import { LogOutIcon, UserIcon } from "@lucide/vue";
import { type DropdownOption, NButton, NDropdown, NText, useMessage } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useAuthStore } from "@/stores/auth.store";

defineProps<{ show: boolean }>();

const emit = defineEmits<{ "update:show": [open: boolean]; navigate: [] }>();

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { user } = storeToRefs(auth);
const signingOut = ref(false);

const label = computed(() => {
  const name = user.value?.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return user.value?.email ?? "…";
});

const roleLabel = computed(() =>
  user.value?.role === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser"),
);

const person = computed(() => ({
  name: user.value?.name ?? null,
  email: user.value?.email ?? "",
}));

const options = computed<DropdownOption[]>(() => [
  {
    key: "account",
    type: "render",
    render: () => h(NText, { class: "user-menu-account" }, user.value?.email ?? ""),
  },
  {
    key: "role",
    type: "render",
    render: () => h(NText, { class: "user-menu-role" }, roleLabel.value),
  },
  { key: "divider", type: "divider" },
  {
    key: "profile",
    label: t("profile.menu"),
    icon: () => h(UserIcon, { size: 16 }),
  },
  {
    key: "sign-out",
    label: t("common.signOut"),
    icon: () => h(LogOutIcon, { size: 16 }),
  },
]);

async function signOut(): Promise<void> {
  signingOut.value = true;
  try {
    await auth.logout();
    message.success(t("auth.signedOut"));
    await router.push({ name: "login" });
  } finally {
    signingOut.value = false;
  }
}

function onSelect(key: string): void {
  if (key === "sign-out") {
    void signOut();
    return;
  }
  if (key === "profile") {
    void router.push({ name: "profile" });
    emit("navigate");
  }
}

function onShow(open: boolean): void {
  emit("update:show", open);
}
</script>

<template>
  <NDropdown
    trigger="click"
    placement="top-end"
    :show="show"
    :options="options"
    @update:show="onShow"
    @select="onSelect"
  >
    <NButton quaternary circle :loading="signingOut" :aria-label="label">
      <PersonAvatar :person="person" :size="28" />
    </NButton>
  </NDropdown>
</template>

<style scoped>
:deep(.user-menu-account),
:deep(.user-menu-role) {
  padding: 8px 12px;
  margin-right: 8px;
  margin-left: 8px;
  text-align: right;
}

:deep(.user-menu-role) {
  padding-top: 0;
}
</style>
