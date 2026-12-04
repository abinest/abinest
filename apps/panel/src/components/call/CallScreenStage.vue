<script setup lang="ts">
import { MaximizeIcon, MinimizeIcon } from "@lucide/vue";
import { useEventListener } from "@vueuse/core";
import { NButton, NIcon } from "naive-ui";
import { computed, ref, useTemplateRef, watchPostEffect } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ stream: MediaStream; sharer: string }>();

const { t } = useI18n();
const stage = useTemplateRef<HTMLDivElement>("stage");
const video = useTemplateRef<HTMLVideoElement>("video");
// False or missing where elements cannot go full screen, as on iPhone Safari.
const canFullscreen = document.fullscreenEnabled;
const fullscreen = ref(false);
const fullscreenLabel = computed(() =>
  fullscreen.value ? t("calls.screen.exitFullscreen") : t("calls.screen.fullscreen"),
);

// srcObject has no attribute form, so it cannot be bound in the template.
watchPostEffect(() => {
  if (video.value) {
    video.value.srcObject = props.stream;
  }
});

useEventListener(document, "fullscreenchange", () => {
  fullscreen.value = document.fullscreenElement === stage.value;
});

function toggleFullscreen(): void {
  const change = fullscreen.value ? document.exitFullscreen() : stage.value?.requestFullscreen();
  // A browser may refuse; the screen then stays where it is.
  void change?.catch(() => undefined);
}
</script>

<template>
  <div ref="stage" class="call-screen-stage">
    <!-- Muted: shared audio already plays through the call's audio players. -->
    <video
      ref="video"
      class="call-screen-video"
      muted
      autoplay
      playsinline
      :aria-label="t('calls.screen.stage', { name: sharer })"
    />
    <span v-if="canFullscreen" class="call-screen-fullscreen">
      <NButton
        data-action="fullscreen"
        circle
        quaternary
        :aria-label="fullscreenLabel"
        :title="fullscreenLabel"
        @click="toggleFullscreen"
      >
        <template #icon>
          <NIcon>
            <MinimizeIcon v-if="fullscreen" />
            <MaximizeIcon v-else />
          </NIcon>
        </template>
      </NButton>
    </span>
  </div>
</template>

<style scoped>
.call-screen-stage {
  position: relative;
  flex: 1 1 0;
  min-height: 12rem;
  overflow: hidden;
  border-radius: 10px;
  /* The action colour is translucent in dark, which would let the view's pattern through. */
  background: linear-gradient(var(--action-color), var(--action-color)), var(--body-color);
}

.call-screen-stage:fullscreen {
  border-radius: 0;
}

/* Out of flow, so the capture's own size never pushes the tiles off the screen. */
.call-screen-video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

/* An opaque backing keeps the control legible over any shared content. */
.call-screen-fullscreen {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  border-radius: 50%;
  background: var(--card-color);
}
</style>
