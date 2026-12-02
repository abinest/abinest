<script setup lang="ts">
import { NButton, NFlex, NModal, NText } from "naive-ui";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { CircleStencil, Cropper } from "vue-advanced-cropper";
import "vue-advanced-cropper/dist/style.css";
import { useI18n } from "vue-i18n";

import { canvasToAvatarFile } from "@/lib/avatar-crop";

interface ImageSize {
  width: number;
  height: number;
}

interface Area extends ImageSize {
  left: number;
  top: number;
}

interface CropperResult {
  canvas?: HTMLCanvasElement;
  coordinates: { width: number; height: number };
  image: ImageSize;
}

interface CropperExpose {
  getResult: () => CropperResult;
}

const props = defineProps<{
  show: boolean;
  file: File | null;
  pending: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  "update:show": [value: boolean];
  confirm: [file: File];
}>();

const { t } = useI18n();

const previewUrl = ref<string | null>(null);
const ready = ref(false);
const exporting = ref(false);
const cropperRef = ref<CropperExpose | null>(null);

const stencilProps = {
  movable: false,
  resizable: false,
  handlers: {
    eastNorth: false,
    north: false,
    westNorth: false,
    west: false,
    westSouth: false,
    south: false,
    eastSouth: false,
    east: false,
  },
  lines: {
    north: false,
    west: false,
    south: false,
    east: false,
  },
};

const resizeImage = {
  wheel: true,
  touch: true,
  adjustStencil: false,
};

const busy = computed(() => props.pending || exporting.value);

function releasePreview(): void {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = null;
  }
  ready.value = false;
}

watch(
  () => (props.show ? props.file : null),
  (file) => {
    releasePreview();
    if (file) {
      previewUrl.value = URL.createObjectURL(file);
    }
  },
);

onBeforeUnmount(releasePreview);

/**
 * Fit the whole photo in the stage. The cropper forces the visible area onto the
 * stage aspect by rewriting its height, which crops anything taller than the stage.
 * Expand the area past the photo on the leftover axis so that rewrite stays a contain.
 */
function defaultVisibleArea({
  imageSize,
  boundaries,
}: {
  imageSize: ImageSize;
  boundaries: ImageSize;
}): Area {
  const stageAspect =
    boundaries.height > 0
      ? boundaries.width / boundaries.height
      : imageSize.width / imageSize.height;
  const imageAspect = imageSize.height > 0 ? imageSize.width / imageSize.height : stageAspect;
  if (imageAspect >= stageAspect) {
    const height = imageSize.width / stageAspect;
    return {
      width: imageSize.width,
      height,
      left: 0,
      top: (imageSize.height - height) / 2,
    };
  }
  const width = imageSize.height * stageAspect;
  return {
    width,
    height: imageSize.height,
    left: (imageSize.width - width) / 2,
    top: 0,
  };
}

function defaultSize({ imageSize }: { imageSize: ImageSize }): ImageSize {
  const side = Math.min(imageSize.width, imageSize.height);
  return { width: side, height: side };
}

function close(): void {
  if (busy.value) {
    return;
  }
  emit("update:show", false);
}

function onShowUpdate(open: boolean): void {
  if (!open) {
    close();
  }
}

async function confirmCrop(): Promise<void> {
  if (busy.value || !ready.value) {
    return;
  }
  const canvas = cropperRef.value?.getResult().canvas;
  if (!canvas) {
    return;
  }
  exporting.value = true;
  try {
    const file = await canvasToAvatarFile(canvas);
    emit("confirm", file);
  } catch {
    exporting.value = false;
    return;
  }
  exporting.value = false;
}

function onConfirm(): void {
  void confirmCrop();
}
</script>

<template>
  <NModal
    class="avatar-crop-dialog"
    :show="show"
    preset="card"
    :title="t('profile.cropTitle')"
    :mask-closable="!busy"
    :closable="!busy"
    :close-on-esc="!busy"
    @update:show="onShowUpdate"
  >
    <NFlex vertical :size="16">
      <Cropper
        v-if="previewUrl"
        ref="cropperRef"
        class="avatar-crop-stage"
        :src="previewUrl"
        :stencil-component="CircleStencil"
        :stencil-props="stencilProps"
        :default-visible-area="defaultVisibleArea"
        :default-size="defaultSize"
        :resize-image="resizeImage"
        :move-image="{ mouse: true, touch: true }"
        image-restriction="stencil"
        priority="visible-area"
        default-boundaries="fill"
        :auto-zoom="false"
        :transitions="false"
        @ready="ready = true"
      />
      <NText depth="3">{{ t("profile.cropHint") }}</NText>
      <NText v-if="error" type="error">{{ error }}</NText>
      <NFlex justify="end" :size="8">
        <NButton quaternary :disabled="busy" @click="close">
          {{ t("common.cancel") }}
        </NButton>
        <NButton type="primary" :loading="busy" :disabled="!ready || busy" @click="onConfirm">
          {{ t("profile.cropConfirm") }}
        </NButton>
      </NFlex>
    </NFlex>
  </NModal>
</template>

<style>
.n-modal.avatar-crop-dialog {
  width: min(26rem, calc(100vw - 2rem));
}
</style>

<style scoped>
.avatar-crop-stage {
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  background: var(--modal-color);
}

.avatar-crop-stage :deep(.vue-advanced-cropper__background) {
  background: var(--modal-color);
}

.avatar-crop-stage :deep(.vue-advanced-cropper__foreground) {
  background: var(--text-color-2);
  opacity: 0.45;
}

.avatar-crop-stage :deep(.vue-circle-stencil) {
  cursor: grab;
}

.avatar-crop-stage :deep(.vue-circle-stencil__preview) {
  outline: 1px solid var(--divider-color);
  outline-offset: -1px;
}
</style>
