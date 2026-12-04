<script setup lang="ts">
import { type CallView } from "@abinest/contracts";
import { PhoneIcon, PhoneOffIcon } from "@lucide/vue";
import { NButton, NFlex, NIcon, NText, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import CallGroupFace from "@/components/call/CallGroupFace.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useCallError } from "@/composables/useCallError";
import { useCallLabel } from "@/composables/useCallLabel";
import { useCallStore } from "@/stores/call.store";

const props = defineProps<{
  call: CallView;
}>();

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();
const { callPeer, callLabel } = useCallLabel();
const pending = ref<"accept" | "decline" | null>(null);

const peer = computed(() => callPeer(props.call));
const label = computed(() => callLabel(props.call));

async function run(action: "accept" | "decline"): Promise<void> {
  pending.value = action;
  try {
    await (action === "accept"
      ? calls.accept(props.call.id, { endActive: true })
      : calls.decline(props.call.id));
  } catch (error) {
    message.error(callErrorMessage(error));
    await calls.sync().catch(() => undefined);
  } finally {
    pending.value = null;
  }
}
</script>

<template>
  <div v-if="label" class="call-waiting">
    <span class="call-waiting-who">
      <span class="call-waiting-face">
        <PersonAvatar v-if="peer" :person="peer" :size="28" />
        <CallGroupFace v-else :size="28" />
      </span>
      <NText class="call-waiting-text" role="status">
        {{ t("calls.waiting", { name: label }) }}
      </NText>
    </span>
    <NFlex class="call-waiting-actions" :size="8" :wrap="false">
      <NButton
        data-action="decline"
        size="small"
        secondary
        type="error"
        :loading="pending === 'decline'"
        :disabled="pending !== null"
        @click="run('decline')"
      >
        <template #icon>
          <NIcon><PhoneOffIcon /></NIcon>
        </template>
        {{ t("calls.decline") }}
      </NButton>
      <NButton
        data-action="accept"
        size="small"
        type="primary"
        :loading="pending === 'accept'"
        :disabled="pending !== null || calls.joining"
        @click="run('accept')"
      >
        <template #icon>
          <NIcon><PhoneIcon /></NIcon>
        </template>
        {{ t("calls.endAndAccept") }}
      </NButton>
    </NFlex>
  </div>
</template>

<style scoped>
.call-waiting {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.call-waiting-who {
  display: flex;
  flex: 1 1 10rem;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.call-waiting-face {
  position: relative;
  display: flex;
  flex-shrink: 0;
  margin: 3px;
}

.call-waiting-face::after {
  position: absolute;
  inset: -3px;
  border: 2px solid var(--primary-color);
  border-radius: 50%;
  content: "";
  pointer-events: none;
  animation: call-waiting-ring 1.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.call-waiting-text {
  min-width: 0;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.call-waiting-actions {
  margin-inline-start: auto;
}

@keyframes call-waiting-ring {
  from {
    opacity: 1;
    transform: scale(0.94);
  }

  to {
    opacity: 0;
    transform: scale(1.22);
  }
}

@media (prefers-reduced-motion: reduce) {
  .call-waiting-face::after {
    animation: none;
  }
}
</style>
