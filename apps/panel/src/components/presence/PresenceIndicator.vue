<script setup lang="ts">
import { type DisplayedPresence, type UserAvailability } from "@abinest/contracts";
import { NText } from "naive-ui";
import { computed, toRef, watch, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";

import PresenceDot from "@/components/presence/PresenceDot.vue";
import { registerPresenceIds, usePresenceStatus } from "@/composables/usePresenceWatch";

const props = withDefaults(
  defineProps<{
    /** Other user — public status from the watch map. */
    userId?: string | null;
    /** Caller's raw preference (includes INVISIBLE); skips watch registration. */
    selfAvailability?: UserAvailability | null;
    /** Compact label beside the face (admin detail). */
    showLabel?: boolean;
    /** Dot diameter over the avatar. */
    size?: number;
  }>(),
  {
    userId: null,
    selfAvailability: null,
    showLabel: false,
    size: 8,
  },
);

const { t } = useI18n();

const isSelf = computed(() => props.selfAvailability != null);
const publicStatus = usePresenceStatus(toRef(props, "userId"));

const status = computed<DisplayedPresence | UserAvailability>(() => {
  if (props.selfAvailability != null) {
    return props.selfAvailability;
  }
  return publicStatus.value;
});

const label = computed(() => {
  switch (status.value) {
    case "AVAILABLE":
      return t("presence.available");
    case "AWAY":
      return t("presence.away");
    case "BUSY":
      return t("presence.busy");
    case "DO_NOT_DISTURB":
      return t("presence.doNotDisturb");
    case "INVISIBLE":
      return t("presence.appearOffline");
    case "OFFLINE":
      return t("presence.offline");
  }
});

let unregister: (() => void) | null = null;

watch(
  () => [props.userId, isSelf.value] as const,
  ([userId, self]) => {
    unregister?.();
    unregister = null;
    if (!self && userId) {
      unregister = registerPresenceIds([userId]);
    }
  },
  { immediate: true },
);

onUnmounted(() => {
  unregister?.();
  unregister = null;
});
</script>

<template>
  <span class="presence-indicator" :aria-label="label">
    <span class="presence-indicator-face">
      <slot />
      <PresenceDot class="presence-indicator-dot" :status="status" :size="size" />
    </span>
    <NText v-if="showLabel" class="presence-indicator-label" depth="3">{{ label }}</NText>
  </span>
</template>

<style scoped>
.presence-indicator {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.presence-indicator-face {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
}

.presence-indicator-dot {
  position: absolute;
  right: 0;
  bottom: 0;
}

.presence-indicator-label {
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
}
</style>
