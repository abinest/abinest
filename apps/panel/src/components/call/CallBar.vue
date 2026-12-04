<script setup lang="ts">
import { PhoneOffIcon, XIcon } from "@lucide/vue";
import { useTimeoutFn } from "@vueuse/core";
import { NButton, NCard, NDivider, NIcon, NText } from "naive-ui";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import CallControls from "@/components/call/CallControls.vue";
import CallIdentity from "@/components/call/CallIdentity.vue";
import CallWaitingNotice from "@/components/call/CallWaitingNotice.vue";
import { useCallElapsed } from "@/composables/useCallElapsed";
import { useCallEndStatus } from "@/composables/useCallEndStatus";
import { useCallLabel } from "@/composables/useCallLabel";
import { useCallShareMarks } from "@/composables/useCallShareMarks";
import { useCallViewRoute } from "@/composables/useCallViewRoute";
import { useCallStore } from "@/stores/call.store";

const props = withDefaults(
  defineProps<{
    /** The directory, and with it the call banner, is always on screen. */
    directoryVisible?: boolean;
  }>(),
  { directoryVisible: false },
);

const ENDED_NOTICE_MS = 6_000;

const { t } = useI18n();
const router = useRouter();
const calls = useCallStore();
const { elapsed } = useCallElapsed();
const { endStatus } = useCallEndStatus();
const { callPeer, callLabel } = useCallLabel();
const { shownCallId } = useCallViewRoute();

const onView = computed(() => calls.current !== null && calls.current.id === shownCallId.value);

// While joining, the previous call's end is a step of the switch, not news.
const endedCall = computed(() => {
  const ended = calls.current || calls.joining ? null : calls.lastEnded;
  return ended?.id === shownCallId.value ? null : ended;
});
const call = computed(() => calls.current ?? endedCall.value);
const peer = computed(() => (call.value ? callPeer(call.value) : undefined));
const label = computed(() => (call.value ? callLabel(call.value) : null));

const status = computed(() => {
  if (endedCall.value) {
    return endStatus(endedCall.value);
  }
  return calls.phase === "outgoing" ? t("calls.calling") : null;
});

// The directory banner already shows the held call, so repeating it here would show it twice.
const showsHeld = computed(
  () => !props.directoryVisible && calls.current !== null && !onView.value,
);
const visible = computed(
  () =>
    label.value !== null &&
    (showsHeld.value || endedCall.value !== null || calls.waiting.length > 0),
);
const outgoing = computed(() => calls.phase === "outgoing");
const { peerSharer, peerSharingId, ownSharingId, describedBy } = useCallShareMarks();

function openCall(): void {
  const callId = calls.current?.id;
  if (callId) {
    void router.push({ name: "call", params: { callId } });
  }
}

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
  <!-- Outside the bar: the banner has no live region, and one inside a button is unreliable. -->
  <span v-if="outgoing && !onView" class="call-bar-announcer" role="status">
    {{ t("calls.calling") }}
  </span>
  <div v-if="visible && label" class="call-bar-anchor" :class="{ floating: directoryVisible }">
    <section class="call-bar" :aria-label="t('calls.bar')">
      <NCard class="call-bar-card" size="small">
        <div v-if="showsHeld" class="call-bar-row">
          <NButton
            class="call-bar-open"
            text
            :aria-label="t('calls.openCall', { name: label })"
            :title="t('calls.openCall', { name: label })"
            :aria-describedby="describedBy"
            @click="openCall"
          >
            <CallIdentity
              :label="label"
              :person="peer"
              :status="status ?? elapsed ?? ''"
              :ringing="outgoing"
              :live="!outgoing"
              :muted="calls.muted"
              :sharer="peerSharer"
              :sharing-id="peerSharingId"
              :own-sharing="calls.sharing"
              :own-sharing-id="ownSharingId"
            />
          </NButton>
          <CallControls />
        </div>
        <div v-else-if="endedCall" class="call-bar-row">
          <span class="call-bar-ended">
            <NText class="call-bar-ended-icon" depth="2">
              <NIcon :size="18"><PhoneOffIcon /></NIcon>
            </NText>
            <span class="call-bar-ended-copy">
              <NText class="call-bar-ended-name" strong>{{ label }}</NText>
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
  box-shadow: var(--box-shadow-2);
  animation: call-bar-in 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.call-bar-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.call-bar-open {
  flex: 1 1 auto;
  min-width: 0;
  justify-content: flex-start;
}

/* The button's own content box must shrink too, or a long name pushes the controls out. */
.call-bar-open :deep(.n-button__content) {
  min-width: 0;
  max-width: 100%;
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
  background: var(--hover-color);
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
