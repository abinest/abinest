<script setup lang="ts">
import {
  DownloadIcon,
  ExpandIcon,
  FileIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  ImageIcon,
} from "@lucide/vue";
import { NButton, NFlex, NIcon, NProgress, NText } from "naive-ui";
import { computed, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { attachmentMeta, isPreviewImage } from "@/lib/message-file";

const props = withDefaults(
  defineProps<{
    name: string;
    mimeType: string;
    byteSize?: number | null;
    href?: string | null;
    previewable?: boolean;
    thumbSrc?: string | null;
    progress?: number | null;
    progressLabel?: string | null;
  }>(),
  {
    byteSize: null,
    href: null,
    previewable: false,
    thumbSrc: null,
    progress: null,
    progressLabel: null,
  },
);

const emit = defineEmits<{ inspect: [] }>();

const { locale, t } = useI18n();

const meta = computed(() => attachmentMeta(props.mimeType, props.byteSize, locale.value));
const icon = computed<Component>(() => {
  if (isPreviewImage(props.mimeType)) {
    return ImageIcon;
  }
  if (props.mimeType.includes("spreadsheet")) {
    return FileSpreadsheetIcon;
  }
  if (
    props.mimeType === "application/pdf" ||
    props.mimeType === "text/plain" ||
    props.mimeType.includes("wordprocessing")
  ) {
    return FileTextIcon;
  }
  return FileIcon;
});
const thumbFailed = ref(false);
const showThumb = computed(
  () => props.thumbSrc != null && props.thumbSrc.length > 0 && !thumbFailed.value,
);

watch(
  () => props.thumbSrc,
  () => {
    thumbFailed.value = false;
  },
);

const showActions = computed(
  () => (props.href != null && props.href.length > 0) || props.previewable,
);
</script>

<template>
  <div
    class="attachment-file-chip"
    :class="{ 'attachment-file-chip--actions': showActions }"
    :title="name"
  >
    <NFlex class="attachment-file-chip-inner" align="center" :size="10" :wrap="false">
      <img
        v-if="showThumb"
        class="attachment-file-chip-thumb"
        :src="thumbSrc ?? undefined"
        alt=""
        @error="thumbFailed = true"
      />
      <NIcon v-else class="attachment-file-chip-icon" :size="18" :component="icon" />
      <NFlex class="attachment-file-chip-copy" vertical :size="0">
        <NText class="attachment-file-chip-name">{{ name }}</NText>
        <NText class="attachment-file-chip-meta" depth="3">{{ meta }}</NText>
      </NFlex>
      <slot />
    </NFlex>
    <div v-if="showActions" class="attachment-file-chip-actions">
      <NButton
        v-if="href"
        class="attachment-file-chip-action"
        tag="a"
        circle
        :href="href"
        :download="name"
        :aria-label="t('rooms.downloadAttachment', { name })"
      >
        <DownloadIcon :size="18" />
      </NButton>
      <NButton
        v-if="previewable"
        class="attachment-file-chip-action"
        circle
        :aria-label="t('rooms.inspectAttachment', { name })"
        @click="emit('inspect')"
      >
        <ExpandIcon :size="18" />
      </NButton>
    </div>
    <NProgress
      v-if="progress != null"
      class="attachment-file-chip-progress"
      type="line"
      :percentage="progress"
      :show-indicator="false"
      :height="4"
      :aria-label="progressLabel ?? undefined"
    />
  </div>
</template>

<style scoped>
.attachment-file-chip {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  max-width: min(20rem, 100%);
  padding: 6px 10px 6px 6px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  border-radius: 8px;
  color: inherit;
  background: transparent;
  transition:
    background-color 160ms ease,
    border-color 160ms ease;
}

.attachment-file-chip-inner {
  min-width: 0;
  flex: 1;
}

.attachment-file-chip-thumb,
.attachment-file-chip-icon {
  flex-shrink: 0;
}

.attachment-file-chip-thumb {
  display: block;
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  min-width: 40px;
  min-height: 40px;
  max-width: 40px;
  max-height: 40px;
  border-radius: 8px;
  object-fit: cover;
  background: color-mix(in srgb, currentColor 8%, transparent);
}

.attachment-file-chip-icon {
  display: grid;
  flex: 0 0 40px;
  place-items: center;
  width: 40px;
  height: 40px;
  min-width: 40px;
  min-height: 40px;
  border-radius: 8px;
  background: color-mix(in srgb, currentColor 8%, transparent);
}

.attachment-file-chip-copy {
  min-width: 0;
  flex: 1;
}

.attachment-file-chip-name,
.attachment-file-chip-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-file-chip-name {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.3;
}

.attachment-file-chip-meta {
  font-size: 12px;
  line-height: 1.3;
}

.attachment-file-chip-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.attachment-file-chip-progress {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: block;
  pointer-events: none;
}

.attachment-file-chip:hover,
.attachment-file-chip:focus-within {
  background: color-mix(in srgb, var(--primary-color) 8%, transparent);
  border-color: color-mix(in srgb, var(--primary-color) 35%, transparent);
}

@media (hover: hover) {
  .attachment-file-chip--actions .attachment-file-chip-actions {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: rgb(16 16 20 / 85%);
    opacity: 0;
    pointer-events: none;
    transition: opacity 160ms ease;
  }

  .attachment-file-chip--actions:hover .attachment-file-chip-actions,
  .attachment-file-chip--actions:focus-within .attachment-file-chip-actions {
    opacity: 1;
    pointer-events: auto;
  }

  .attachment-file-chip-action {
    color: rgb(255 255 255 / 0.94);
    --n-text-color: rgb(255 255 255 / 0.94);
    --n-color-hover: rgb(255 255 255 / 0.16);
    --n-color-pressed: rgb(255 255 255 / 0.22);
  }
}
</style>
