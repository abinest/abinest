<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const displayName = computed(() => user.value?.name ?? user.value?.email ?? "");
const roleLabel = computed(() => user.value?.role ?? "");
</script>

<template>
  <div class="mx-auto max-w-4xl space-y-8">
    <div class="space-y-1">
      <h1 class="text-2xl font-semibold tracking-tight">{{ t("dashboard.title") }}</h1>
      <p class="text-muted-foreground">
        {{ t("dashboard.welcome", { name: displayName }) }}
      </p>
    </div>

    <section class="space-y-3">
      <h2 class="text-muted-foreground text-sm font-medium tracking-wide uppercase">
        {{ t("dashboard.accountTitle") }}
      </h2>

      <div class="bg-card divide-border divide-y rounded-xl border">
        <div class="flex items-center justify-between gap-4 px-4 py-3">
          <div class="min-w-0">
            <p class="truncate font-medium">{{ displayName }}</p>
            <p class="text-muted-foreground truncate text-sm">{{ user?.email }}</p>
          </div>
          <span
            class="bg-muted text-muted-foreground shrink-0 rounded-md px-2 py-1 text-xs font-medium tracking-wide uppercase"
          >
            {{ roleLabel }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
