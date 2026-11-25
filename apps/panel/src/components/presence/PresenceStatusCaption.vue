<script setup lang="ts">
import { type DisplayedPresence } from "@abinest/contracts";
import { NText } from "naive-ui";
import { computed, toRef } from "vue";
import { useI18n } from "vue-i18n";

import PresenceDot from "@/components/presence/PresenceDot.vue";
import { usePresenceStatus } from "@/composables/usePresenceWatch";

const props = defineProps<{
  userId: string;
}>();

const { t } = useI18n();
const status = usePresenceStatus(toRef(props, "userId"));

const label = computed(() => {
  const value: DisplayedPresence = status.value;
  switch (value) {
    case "AVAILABLE":
      return t("presence.available");
    case "AWAY":
      return t("presence.away");
    case "BUSY":
      return t("presence.busy");
    case "DO_NOT_DISTURB":
      return t("presence.doNotDisturb");
    case "OFFLINE":
      return t("presence.offline");
  }
});
</script>

<template>
  <span class="presence-status-caption" :aria-label="label">
    <PresenceDot :status="status" :size="7" />
    <NText class="presence-status-caption-label" depth="3">{{ label }}</NText>
  </span>
</template>

<style scoped>
.presence-status-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  max-width: 100%;
}

.presence-status-caption-label {
  overflow: hidden;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.01em;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
