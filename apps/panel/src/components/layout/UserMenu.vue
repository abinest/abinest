<script setup lang="ts">
import { ChevronDownIcon, ChevronUpIcon, LogOutIcon } from "@lucide/vue";
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const label = computed(() => user.value?.name ?? user.value?.email ?? "…");

const isOpen = ref(false);

async function signOut(): Promise<void> {
  await auth.logout();
  await router.push({ name: "login" });
}

function onUpdateOpen(open: boolean): void {
  isOpen.value = open;
}
</script>

<template>
  <DropdownMenu @update:open="onUpdateOpen">
    <DropdownMenuTrigger as-child>
      <Button type="button" variant="ghost" class="max-w-44 gap-1 px-2" :aria-label="label">
        <span class="truncate text-sm">{{ label }}</span>
        <ChevronDownIcon v-if="!isOpen" class="size-3.5 opacity-70" />
        <ChevronUpIcon v-if="isOpen" class="size-3.5 opacity-70" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-56">
      <DropdownMenuLabel class="font-normal">
        {{ t("auth.loggedInAs", { email: user?.email ?? "" }) }}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem @click="void signOut()">
        <LogOutIcon />
        {{ t("common.signOut") }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
