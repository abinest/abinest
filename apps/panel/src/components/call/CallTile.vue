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
    avatarSize?: number;
    stream?: MediaStream | null;
    mirrored?: boolean;
  }>(),
  {
    self: false,
    ringing: false,
    speaking: false,
    muted: false,
    compact: false,
    avatarSize: 80,
    stream: null,
    mirrored: false,
  },
);

const { t } = useI18n();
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
      <PersonAvatar v-else :person="participant.user" :size="compact ? 32 : avatarSize" />
    </span>
    <span class="call-tile-identity">
      <span class="call-tile-caption">
        <NText class="call-tile-name" strong :title="label">{{ label }}</NText>
        <NTag v-if="self" class="call-tile-you" size="small" round :bordered="false">
          {{ t("calls.you") }}
        </NTag>
        <span v-if="muted" class="call-tile-muted" role="img" :aria-label="mutedLabel">
          <NText type="warning">
            <NIcon :size="14"><MicOffIcon /></NIcon>
          </NText>
        </span>
      </span>
      <NText v-if="ringing" class="call-tile-status" depth="3">{{ t("calls.ringing") }}</NText>
    </span>
  </NCard>
</template>

<style scoped>
.call-tile {
  min-width: 0;
  border-radius: 10px;
  aspect-ratio: 16 / 9;
}

.call-tile :deep(.call-tile-content) {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  padding: 0;
}

.call-tile-face {
  position: relative;
  display: flex;
  border-radius: 50%;
}

.call-tile-face--video {
  position: absolute;
  inset: 0;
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

/* The grid clips an outline outside the tile, and the video covers one inside. */
.call-tile-face--video.call-tile-face--speaking {
  outline: none;
}

.call-tile-face--video.call-tile-face--speaking::after {
  position: absolute;
  inset: 0;
  border: 3px solid var(--primary-color);
  border-radius: inherit;
  content: "";
  pointer-events: none;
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

/* Opaque, so the name stays legible over any video. */
.call-tile-identity {
  position: absolute;
  bottom: 8px;
  left: 8px;
  display: flex;
  box-sizing: border-box;
  max-width: calc(100% - 16px);
  align-items: center;
  gap: 8px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--card-color);
}

.call-tile-caption {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.call-tile-name {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-tile-you,
.call-tile-muted,
.call-tile-status {
  flex-shrink: 0;
}

.call-tile-muted {
  display: flex;
}

.call-tile-status {
  font-size: 12px;
}

.call-tile--compact {
  flex: none;
  width: 12rem;
}

.call-tile--compact .call-tile-identity {
  bottom: 4px;
  left: 4px;
  max-width: calc(100% - 8px);
  padding: 1px 6px;
}

.call-tile--compact .call-tile-name {
  font-size: 12px;
}

.call-tile--compact .call-tile-face--speaking {
  outline-offset: 2px;
}

/* Two to a row on a phone. */
@container (max-width: 560px) {
  .call-tile--compact {
    width: 10rem;
  }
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
