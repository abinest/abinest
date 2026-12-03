<script setup lang="ts">
import { NButton, NCard } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import CallControls from "@/components/call/CallControls.vue";
import CallIdentity from "@/components/call/CallIdentity.vue";
import { useCallElapsed } from "@/composables/useCallElapsed";
import { useCallLabel } from "@/composables/useCallLabel";
import { useCallShareMarks } from "@/composables/useCallShareMarks";
import { useCallViewRoute } from "@/composables/useCallViewRoute";
import { useCallStore } from "@/stores/call.store";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const router = useRouter();
const calls = useCallStore();
const { elapsed } = useCallElapsed();
const { shownCallId } = useCallViewRoute();
const { callPeer, callLabel } = useCallLabel();

const peer = computed(() => (calls.current ? callPeer(calls.current) : undefined));
const label = computed(() => (calls.current ? callLabel(calls.current) : null));
const visible = computed(() => calls.current !== null && calls.current.id !== shownCallId.value);
const status = computed(() =>
  calls.phase === "outgoing" ? t("calls.calling") : (elapsed.value ?? ""),
);

const { peerSharer, peerSharingId, ownSharingId, describedBy } = useCallShareMarks();

function openCall(): void {
  const callId = calls.current?.id;
  if (!callId) {
    return;
  }
  void router.push({ name: "call", params: { callId } });
  // Closes the directory drawer on narrow screens.
  emit("navigate");
}
</script>

<template>
  <!-- No live region: the call bar announces this state. -->
  <section v-if="visible && label" class="directory-call" :aria-label="t('calls.activeCall')">
    <NCard class="directory-call-card" size="small">
      <NButton
        class="directory-call-open"
        text
        :aria-label="t('calls.openCall', { name: label })"
        :title="t('calls.openCall', { name: label })"
        :aria-describedby="describedBy"
        @click="openCall"
      >
        <CallIdentity
          :label="label"
          :person="peer"
          :status="status"
          :size="32"
          :ringing="calls.phase === 'outgoing'"
          :live="calls.phase === 'in-call'"
          :muted="calls.muted"
          :sharer="peerSharer"
          :sharing-id="peerSharingId"
          :own-sharing="calls.sharing"
          :own-sharing-id="ownSharingId"
        />
      </NButton>
      <CallControls class="directory-call-controls" block />
    </NCard>
  </section>
</template>

<style scoped>
.directory-call {
  flex-shrink: 0;
  padding: 8px;
  border-top: 1px solid var(--divider-color);
}

/* A primary tint marks the live call, as it marks the active room above. */
.directory-call-card {
  border-radius: 10px;
  background-image: linear-gradient(
    color-mix(in srgb, var(--primary-color) 10%, transparent),
    color-mix(in srgb, var(--primary-color) 10%, transparent)
  );
}

.directory-call-open {
  display: flex;
  width: 100%;
  justify-content: flex-start;
}

.directory-call-controls {
  margin-top: 10px;
}

/* The button's own content box must shrink too, or a long name overflows the card. */
.directory-call-open :deep(.n-button__content) {
  min-width: 0;
  max-width: 100%;
}
</style>
