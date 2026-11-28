<script setup lang="ts">
import { PhoneOffIcon, XIcon } from "@lucide/vue";
import { useTimeoutFn } from "@vueuse/core";
import { NButton, NCard, NDivider, NIcon, NText, useThemeVars } from "naive-ui";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";

import CallControls from "@/components/call/CallControls.vue";
import CallIdentity from "@/components/call/CallIdentity.vue";
import CallWaitingNotice from "@/components/call/CallWaitingNotice.vue";
import { useCallElapsed } from "@/composables/useCallElapsed";
import { personLabel } from "@/lib/person-label";
import { useCallStore } from "@/stores/call.store";

const props = withDefaults(
  defineProps<{
    /** The directory, and with it the call banner, is always on screen. */
    directoryVisible?: boolean;
  }>(),
  { directoryVisible: false },
);

const ENDED_NOTICE_MS = 6_000;

// Naive's overlay elevation; a plain element has no theme CSS variables to read it from.
const theme = useThemeVars();

const { t } = useI18n();
const calls = useCallStore();
const { elapsed } = useCallElapsed();

// While joining, the previous call's end is a step of the switch, not news.
const endedCall = computed(() => (calls.current || calls.joining ? null : calls.lastEnded));
const call = computed(() => calls.current ?? endedCall.value);
const peer = computed(() => (call.value ? calls.otherParticipantOf(call.value)?.user : undefined));

const status = computed(() => {
  const ended = endedCall.value;
  if (!ended) {
    return calls.phase === "outgoing" ? t("calls.calling") : null;
  }
  const mine = peer.value != null && ended.callerId !== peer.value.id;
  const name = peer.value ? personLabel(peer.value) : "";
  if (mine && ended.outcome === "DECLINED") {
    return t("calls.declinedBy", { name });
  }
  if (mine && ended.outcome === "MISSED") {
    return t("calls.noAnswer", { name });
  }
  return t("calls.ended");
});

// The directory banner already shows the held call, so repeating it here would show it twice.
const showsHeld = computed(() => !props.directoryVisible && calls.current !== null);
const visible = computed(
  () =>
    peer.value !== undefined &&
    (showsHeld.value || endedCall.value !== null || calls.waiting.length > 0),
);
const outgoing = computed(() => calls.phase === "outgoing");

const dismissTimer = useTimeoutFn(() => calls.dismissEnded(), ENDED_NOTICE_MS, {
  immediate: false,
});
watch(
  () => endedCall.value?.id,
  (id) => {
    dismissTimer.stop();
    if (id) {
      dismissTimer.start();
    }
  },
  { immediate: true },
);
</script>

<template>
  <!-- On wide screens only the banner shows a ringing call, and it has no live region. -->
  <span v-if="directoryVisible && outgoing" class="call-bar-announcer" role="status">
    {{ t("calls.calling") }}
  </span>
  <div v-if="visible && peer" class="call-bar-anchor" :class="{ floating: directoryVisible }">
    <section class="call-bar" :aria-label="t('calls.bar')">
      <NCard class="call-bar-card" size="small">
        <div v-if="showsHeld" class="call-bar-row">
          <CallIdentity
            :person="peer"
            :status="status ?? elapsed ?? ''"
            :ringing="outgoing"
            :live="!outgoing"
            :muted="calls.muted"
            :announce="outgoing"
          />
          <CallControls />
        </div>
        <div v-else-if="endedCall" class="call-bar-row">
          <span class="call-bar-ended">
            <NText class="call-bar-ended-icon" depth="2">
              <NIcon :size="18"><PhoneOffIcon /></NIcon>
            </NText>
            <span class="call-bar-ended-copy">
              <NText class="call-bar-ended-name" strong>{{ personLabel(peer) }}</NText>
              <NText class="call-bar-ended-status" depth="3" role="status">{{ status }}</NText>
            </span>
          </span>
          <NButton
            data-action="dismiss"
            quaternary
            circle
            :aria-label="t('calls.dismiss')"
            @click="calls.dismissEnded()"
          >
            <template #icon>
              <NIcon><XIcon /></NIcon>
            </template>
          </NButton>
        </div>
        <template v-for="(waiting, index) in calls.waiting" :key="waiting.id">
          <NDivider v-if="showsHeld || index > 0" class="call-bar-divider" />
          <CallWaitingNotice :call="waiting" />
        </template>
      </NCard>
    </section>
  </div>
</template>

<style scoped>
.call-bar-announcer {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* In the flow by default, so it never covers the room header on a narrow screen. */
.call-bar-anchor {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  flex: none;
  justify-content: center;
  padding: 12px 16px 0;
}

/* Beside the directory it only appears briefly, so it floats and pushes nothing. */
.call-bar-anchor.floating {
  height: 0;
  padding-block: 0;
}

.call-bar {
  width: min(30rem, 100%);
}

.floating .call-bar {
  position: absolute;
  top: 12px;
  width: min(30rem, calc(100% - 32px));
}

.call-bar-card {
  border-radius: 10px;
  box-shadow: v-bind("theme.boxShadow2");
  animation: call-bar-in 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.call-bar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.call-bar-ended {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.call-bar-ended-icon {
  display: grid;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 50%;
  background: color-mix(in srgb, currentColor 10%, transparent);
}

.call-bar-ended-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.call-bar-ended-name {
  overflow: hidden;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-bar-ended-status {
  font-size: 12px;
  line-height: 1.3;
}

.call-bar-divider {
  margin-block: 10px;
}

@keyframes call-bar-in {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .call-bar-card {
    animation: none;
  }
}
</style>
