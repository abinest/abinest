<script setup lang="ts">
import { NAlert, NButton } from "naive-ui";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

import { useAuthStore } from "@/stores/auth.store";

const WARNING_DAYS = 7;
const HOUR_IN_MS = 60 * 60 * 1000;
const DAY_IN_MS = 24 * HOUR_IN_MS;
const REFRESH_MS = 60 * 1000;

const { t } = useI18n();
const route = useRoute();
const auth = useAuthStore();

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now();
  }, REFRESH_MS);
});

onBeforeUnmount(() => {
  clearInterval(timer);
});

const remainingMs = computed(() => {
  const expiresAt = auth.user?.passwordExpiresAt;
  return expiresAt == null ? null : new Date(expiresAt).getTime() - now.value;
});

const text = computed(() => {
  const remaining = remainingMs.value;
  if (remaining === null || remaining <= 0 || remaining > WARNING_DAYS * DAY_IN_MS) {
    return null;
  }
  if (remaining < DAY_IN_MS) {
    const hours = Math.max(1, Math.ceil(remaining / HOUR_IN_MS));
    return t("passwordPolicy.expiresInHours", { count: hours }, hours);
  }
  const days = Math.ceil(remaining / DAY_IN_MS);
  return t("passwordPolicy.expiresInDays", { count: days }, days);
});
</script>

<template>
  <NAlert v-if="text" class="password-expiry-notice" type="warning" role="status">
    <span>{{ text }}</span>
    <RouterLink
      v-if="route.name !== 'profile'"
      v-slot="{ href, navigate }"
      :to="{ name: 'profile' }"
      custom
    >
      <NButton tag="a" text type="primary" :href="href" @click="navigate">
        {{ t("passwordPolicy.changeNow") }}
      </NButton>
    </RouterLink>
  </NAlert>
</template>

<style scoped>
.password-expiry-notice {
  flex: none;
  margin: 12px 16px 0;
}

.password-expiry-notice span {
  margin-right: 12px;
}
</style>
