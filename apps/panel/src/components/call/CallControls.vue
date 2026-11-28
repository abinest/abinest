<script setup lang="ts">
import { MicIcon, MicOffIcon, PhoneOffIcon } from "@lucide/vue";
import { NButton, NFlex, NIcon, useMessage } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import { useCallError } from "@/composables/useCallError";
import { useCallStore } from "@/stores/call.store";

withDefaults(defineProps<{ block?: boolean }>(), { block: false });

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();
const hangingUp = ref(false);

async function hangUp(): Promise<void> {
  const callId = calls.current?.id;
  if (!callId) {
    return;
  }
  hangingUp.value = true;
  try {
    await calls.hangUp(callId);
  } catch (error) {
    message.error(callErrorMessage(error));
    await calls.sync().catch(() => undefined);
  } finally {
    hangingUp.value = false;
  }
}

async function toggleMute(): Promise<void> {
  try {
    await calls.toggleMute();
  } catch (error) {
    message.error(callErrorMessage(error));
  }
}
</script>

<template>
  <NFlex class="call-controls" :class="{ 'call-controls--block': block }" :size="8" :wrap="false">
    <NButton
      data-action="mute"
      class="call-control"
      :circle="!block"
      :secondary="!calls.muted"
      :type="calls.muted ? 'warning' : 'default'"
      :aria-pressed="calls.muted"
      :aria-label="calls.muted ? t('calls.unmute') : t('calls.mute')"
      :title="calls.muted ? t('calls.unmute') : t('calls.mute')"
      @click="toggleMute"
    >
      <template #icon>
        <NIcon>
          <MicOffIcon v-if="calls.muted" />
          <MicIcon v-else />
        </NIcon>
      </template>
    </NButton>
    <NButton
      data-action="hang-up"
      class="call-control"
      :circle="!block"
      type="error"
      :loading="hangingUp"
      :aria-label="t('calls.hangUp')"
      :title="t('calls.hangUp')"
      @click="hangUp"
    >
      <template #icon>
        <NIcon><PhoneOffIcon /></NIcon>
      </template>
    </NButton>
  </NFlex>
</template>

<style scoped>
.call-controls {
  flex-shrink: 0;
}

.call-controls--block .call-control {
  flex: 1 1 0;
}
</style>
