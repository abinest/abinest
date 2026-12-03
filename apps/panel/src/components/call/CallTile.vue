<script setup lang="ts">
import { type CallParticipant } from "@abinest/contracts";
import { MicOffIcon } from "@lucide/vue";
import { NCard, NIcon, NTag, NText } from "naive-ui";
import { computed, useTemplateRef, watchPostEffect } from "vue";
import { useI18n } from "vue-i18n";

import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { personLabel } from "@/lib/person-label";

const props = withDefaults(
  defineProps<{
    participant: CallParticipant;
    self?: boolean;
    ringing?: boolean;
    speaking?: boolean;
    muted?: boolean;
    compact?: boolean;
    stream?: MediaStream | null;
    mirrored?: boolean;
  }>(),
  {
    self: false,
    ringing: false,
    speaking: false,
    muted: false,
    compact: false,
    stream: null,
    mirrored: false,
  },
);

const { t } = useI18n();
// The tile is tinted, so the badge takes the plain surface colour to stand off it.
const label = computed(() => personLabel(props.participant.user));
const mutedLabel = computed(() =>
  props.self ? t("calls.mutedBadge") : t("calls.peerMuted", { name: label.value }),
);
const video = useTemplateRef<HTMLVideoElement>("video");

watchPostEffect(() => {
  if (video.value) {
    video.value.srcObject = props.stream;
  }
});
</script>

<template>
  <NCard
    class="call-tile"
    :class="{ 'call-tile--compact': compact }"
    content-class="call-tile-content"
    embedded
    :bordered="false"
  >
    <span
      class="call-tile-face"
      :class="{
        'call-tile-face--video': stream,
        'call-tile-face--ringing': ringing,
        'call-tile-face--speaking': speaking,
      }"
    >
      <!-- Muted: the participant's audio already plays through the call's audio players. -->
      <video
        v-if="stream"
        ref="video"
        class="call-tile-video"
        :class="{ 'call-tile-video--mirrored': mirrored }"
        muted
        autoplay
        playsinline
        :aria-label="t('calls.camera.video', { name: label })"
      />
      <PersonAvatar v-else :person="participant.user" :size="compact ? 40 : 112" />
      <span v-if="muted" class="call-tile-muted" role="img" :aria-label="mutedLabel">
        <NText type="warning">
          <NIcon :size="compact ? 12 : 18"><MicOffIcon /></NIcon>
        </NText>
      </span>
    </span>
    <span class="call-tile-identity">
      <span class="call-tile-caption">
        <NText class="call-tile-name" strong :title="label">{{ label }}</NText>
        <NTag v-if="self" class="call-tile-you" size="small" round :bordered="false">
          {{ t("calls.you") }}
        </NTag>
      </span>
      <NText v-if="!compact || ringing" class="call-tile-status" depth="3">{{
        ringing ? t("calls.ringing") : ""
      }}</NText>
    </span>
  </NCard>
</template>

<style scoped>
.call-tile {
  flex: 1 1 0;
  min-width: 0;
  min-height: 15rem;
  border-radius: 10px;
}

.call-tile :deep(.call-tile-content) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  min-width: 0;
  padding: 16px;
}

.call-tile-face {
  position: relative;
  display: flex;
  border-radius: 50%;
}

.call-tile-face--video {
  flex: 1 1 0;
  align-self: stretch;
  min-height: 0;
  border-radius: 10px;
  background: var(--action-color);
}

/* Out of flow, so the capture's own size never changes the tile's. */
.call-tile-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  object-fit: contain;
}

.call-tile-video--mirrored {
  transform: scaleX(-1);
}

.call-tile-face--speaking {
  outline: 3px solid var(--primary-color);
  outline-offset: 4px;
}

.call-tile-face--ringing::after {
  position: absolute;
  inset: -6px;
  border: 2px solid var(--primary-color);
  border-radius: 50%;
  content: "";
  pointer-events: none;
  animation: call-tile-ring 1.6s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.call-tile-muted {
  position: absolute;
  right: 0;
  bottom: 0;
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 50%;
  background: var(--card-color);
}

.call-tile-face--video .call-tile-muted {
  right: 8px;
  bottom: 8px;
}

.call-tile-identity {
  display: flex;
  max-width: 100%;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.call-tile-caption {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
}

.call-tile-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-tile-you {
  flex-shrink: 0;
}

/* Keeps both faces level whether or not one of them is ringing. */
.call-tile-status {
  min-height: 1.3em;
  font-size: 12px;
  line-height: 1.3;
}

.call-tile--compact {
  flex: 0 1 auto;
  max-width: 16rem;
  min-height: 0;
}

.call-tile--compact :deep(.call-tile-content) {
  flex-direction: row;
  gap: 12px;
  padding: 8px 12px;
}

.call-tile--compact .call-tile-identity {
  min-width: 0;
  align-items: flex-start;
}

.call-tile--compact .call-tile-face--speaking {
  outline-offset: 2px;
}

.call-tile--compact .call-tile-muted {
  right: -4px;
  bottom: -4px;
  width: 20px;
  height: 20px;
}

@keyframes call-tile-ring {
  from {
    opacity: 1;
    transform: scale(0.96);
  }

  to {
    opacity: 0;
    transform: scale(1.18);
  }
}

@media (prefers-reduced-motion: reduce) {
  .call-tile-face--ringing::after {
    animation: none;
  }
}
</style>
