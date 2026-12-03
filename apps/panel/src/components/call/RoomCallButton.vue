<script setup lang="ts">
import { type CallRoomKind } from "@abinest/contracts";
import { PhoneIcon } from "@lucide/vue";
import { NButton, NIcon, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { useCallError } from "@/composables/useCallError";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { normalizeError } from "@/lib/problem-detail";
import { useCallStore } from "@/stores/call.store";

const props = defineProps<{
  roomId: string;
  roomKind: CallRoomKind;
}>();

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callsEnabled, refresh } = usePublicSettings();
const { callErrorMessage } = useCallError();
const pending = ref(false);

const roomCall = computed(() => calls.callInRoom(props.roomId));
const joinable = computed(() => {
  const call = roomCall.value;
  return call && props.roomKind === "GROUP" && calls.participationOf(call)?.state !== "JOINED"
    ? call
    : null;
});
const label = computed(() => t(joinable.value ? "calls.joinCall" : "calls.start"));
const unavailable = computed(
  () => calls.isBusy || calls.joining || (roomCall.value !== null && joinable.value === null),
);

async function enterCall(): Promise<void> {
  const call = joinable.value;
  pending.value = true;
  try {
    await (call ? calls.join(call.id) : calls.start(props.roomId));
  } catch (error) {
    message.error(callErrorMessage(error));
    if (normalizeError(error).code === "CALLS_DISABLED") {
      await refresh();
    }
    // On CALL_IN_PROGRESS this brings in the existing call, so it can be answered.
    await calls.sync().catch(() => undefined);
  } finally {
    pending.value = false;
  }
}
</script>

<template>
  <NButton
    v-if="callsEnabled"
    :type="joinable ? 'primary' : 'default'"
    :quaternary="!joinable"
    :circle="!joinable"
    :secondary="joinable !== null"
    :round="joinable !== null"
    :loading="pending"
    :disabled="unavailable"
    :aria-label="label"
    :title="label"
    @click="enterCall"
  >
    <template #icon>
      <NIcon>
        <PhoneIcon />
      </NIcon>
    </template>
    <template v-if="joinable">{{ t("calls.join") }}</template>
  </NButton>
</template>
