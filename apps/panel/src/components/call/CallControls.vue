<script setup lang="ts">
import {
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  ScreenShareIcon,
  ScreenShareOffIcon,
  VideoIcon,
  VideoOffIcon,
} from "@lucide/vue";
import { NButton, NFlex, NIcon, NPopconfirm, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import CallAudioSettings from "@/components/call/CallAudioSettings.vue";
import CallDeviceMenu from "@/components/call/CallDeviceMenu.vue";
import { useCallError } from "@/composables/useCallError";
import { participantLabel } from "@/composables/useCallLabel";
import { supportsScreenShare } from "@/lib/call-media";
import { useCallStore } from "@/stores/call.store";

const props = withDefaults(
  defineProps<{ block?: boolean; dock?: boolean; hangUpLabel?: string }>(),
  { block: false, dock: false, hangUpLabel: undefined },
);

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();
const hangingUp = ref(false);
const canShare = supportsScreenShare();
const shareLabel = computed(() =>
  calls.sharing ? t("calls.screen.stop") : t("calls.screen.share"),
);
const cameraLabel = computed(() =>
  calls.cameraOn ? t("calls.camera.turnOff") : t("calls.camera.turnOn"),
);
// Set only where starting a share would end someone else's.
const replacedSharer = computed(() => {
  const call = calls.current;
  const screen = calls.remoteScreen;
  return call?.roomKind === "GROUP" && screen && !calls.sharing
    ? participantLabel(call, screen.userId)
    : null;
});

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

async function toggleCamera(): Promise<void> {
  try {
    // Away from the call view the control only ever turns the camera off.
    await calls.setCamera(props.dock && !calls.cameraOn);
  } catch (error) {
    message.error(callErrorMessage(error));
  }
}

function onShareClick(): void {
  if (replacedSharer.value === null) {
    void toggleShare();
  }
}

function confirmShare(): void {
  void toggleShare();
}

async function toggleShare(): Promise<void> {
  try {
    // Nothing may be awaited first: Safari requires the capture within the click.
    await (calls.sharing ? calls.stopScreenShare() : calls.startScreenShare());
  } catch (error) {
    message.error(callErrorMessage(error));
  }
}
</script>

<template>
  <NFlex
    class="call-controls"
    :class="{ 'call-controls--block': block, 'call-controls--dock': dock }"
    :size="dock ? 16 : 8"
    :wrap="false"
  >
    <NButton
      data-action="mute"
      class="call-control"
      :circle="!block"
      :size="dock ? 'large' : 'medium'"
      :secondary="!calls.muted"
      :type="calls.muted ? 'warning' : 'default'"
      :aria-pressed="calls.muted"
      :aria-label="calls.muted ? t('calls.unmute') : t('calls.mute')"
      :title="calls.muted ? t('calls.unmute') : t('calls.mute')"
      @click="toggleMute"
    >
      <template #icon>
        <NIcon :size="dock ? 22 : undefined">
          <MicOffIcon v-if="calls.muted" />
          <MicIcon v-else />
        </NIcon>
      </template>
    </NButton>
    <CallDeviceMenu v-if="dock" />
    <CallAudioSettings v-if="dock" />
    <NButton
      v-if="dock ? calls.phase === 'in-call' : calls.cameraOn"
      data-action="camera"
      class="call-control"
      :circle="!block"
      :size="dock ? 'large' : 'medium'"
      :secondary="!calls.cameraOn"
      :type="calls.cameraOn ? 'primary' : 'default'"
      :disabled="calls.joining || calls.cameraChanging"
      :aria-label="cameraLabel"
      :title="cameraLabel"
      @click="toggleCamera"
    >
      <template #icon>
        <NIcon :size="dock ? 22 : undefined">
          <VideoIcon v-if="calls.cameraOn" />
          <VideoOffIcon v-else />
        </NIcon>
      </template>
    </NButton>
    <!-- Disabled while joining: there is no media session to share through yet. -->
    <NPopconfirm
      v-if="dock && canShare && calls.phase === 'in-call'"
      :disabled="replacedSharer === null"
      :positive-text="t('calls.screen.share')"
      :negative-text="t('common.cancel')"
      @positive-click="confirmShare"
    >
      <template #trigger>
        <NButton
          data-action="share"
          class="call-control"
          circle
          size="large"
          :secondary="!calls.sharing"
          :type="calls.sharing ? 'primary' : 'default'"
          :disabled="calls.joining"
          :aria-label="shareLabel"
          :title="shareLabel"
          @click="onShareClick"
        >
          <template #icon>
            <NIcon :size="22">
              <ScreenShareOffIcon v-if="calls.sharing" />
              <ScreenShareIcon v-else />
            </NIcon>
          </template>
        </NButton>
      </template>
      {{ t("calls.screen.replaceConfirm", { name: replacedSharer ?? "" }) }}
    </NPopconfirm>
    <NButton
      data-action="hang-up"
      class="call-control"
      :circle="!block && !dock"
      :round="dock"
      :size="dock ? 'large' : 'medium'"
      type="error"
      :loading="hangingUp"
      :aria-label="hangUpLabel ?? t('calls.hangUp')"
      :title="hangUpLabel ?? t('calls.hangUp')"
      @click="hangUp"
    >
      <template #icon>
        <NIcon :size="dock ? 22 : undefined"><PhoneOffIcon /></NIcon>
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

/* The audio settings panel is positioned against the whole bar. */
.call-controls--dock {
  position: relative;
}

/* Deep: the audio settings trigger sits inside its component's wrapper. */
.call-controls--dock :deep(.call-control) {
  width: 52px;
  height: 52px;
}

.call-controls--dock .call-control[data-action="hang-up"] {
  width: 84px;
}
</style>
