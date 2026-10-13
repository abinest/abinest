<script setup lang="ts">
import { LogOutIcon } from "@lucide/vue";
import { type DropdownOption, NButton, NDropdown } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const label = computed(() => user.value?.name ?? user.value?.email ?? "…");

const options = computed<DropdownOption[]>(() => [
  {
    key: "account",
    type: "render",
    render: () =>
      h(
        "div",
        { style: "padding: 8px 12px" },
        t("auth.loggedInAs", { email: user.value?.email ?? "" }),
      ),
  },
  { key: "divider", type: "divider" },
  {
    key: "sign-out",
    label: t("common.signOut"),
    icon: () => h(LogOutIcon, { size: 16 }),
  },
]);

async function signOut(): Promise<void> {
  await auth.logout();
  await router.push({ name: "login" });
}

function onSelect(key: string): void {
  if (key === "sign-out") {
    void signOut();
  }
}
</script>

<template>
  <NDropdown trigger="click" :options="options" @select="onSelect">
    <NButton quaternary :aria-label="label">{{ label }}</NButton>
  </NDropdown>
</template>
