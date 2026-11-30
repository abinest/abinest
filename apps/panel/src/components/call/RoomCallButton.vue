<script setup lang="ts">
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
}>();

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callsEnabled, refresh } = usePublicSettings();
const { callErrorMessage } = useCallError();
const starting = ref(false);

const unavailable = computed(
  () => calls.isBusy || calls.joining || calls.callInRoom(props.roomId) !== null,
);

async function start(): Promise<void> {
  starting.value = true;
  try {
    await calls.start(props.roomId);
  } catch (error) {
    message.error(callErrorMessage(error));
    if (normalizeError(error).code === "CALLS_DISABLED") {
      await refresh();
    }
    // On CALL_IN_PROGRESS this brings in the existing call, so it can be answered.
    await calls.sync().catch(() => undefined);
  } finally {
    starting.value = false;
  }
}
</script>

<template>
  <NButton
    v-if="callsEnabled"
    quaternary
    circle
    :loading="starting"
    :disabled="unavailable"
    :aria-label="t('calls.start')"
    :title="t('calls.start')"
    @click="start"
  >
    <template #icon>
      <NIcon>
        <PhoneIcon />
      </NIcon>
    </template>
  </NButton>
</template>
