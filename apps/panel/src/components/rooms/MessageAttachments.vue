<script setup lang="ts">
import { NImage, NImageGroup } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { attachmentContentUrl } from "@/api/files.api";
import AttachmentFileChip from "@/components/rooms/AttachmentFileChip.vue";
import { isPreviewImage } from "@/lib/message-file";
import { type OutboxFileRef } from "@/lib/outbox-files";

const props = defineProps<{
  messageId: string | null;
  files: OutboxFileRef[];
}>();

const { t } = useI18n();
const failedIds = ref(new Set<string>());
const previewHandles = new Map<string, { showPreview: () => void }>();

function imageSrc(file: OutboxFileRef): string | null {
  if (!isPreviewImage(file.mimeType) || failedIds.value.has(file.id)) {
    return null;
  }
  if (file.previewUrl) {
    return file.previewUrl;
  }
  if (props.messageId) {
    return attachmentContentUrl(props.messageId, file.id);
  }
  return null;
}

function downloadHref(file: OutboxFileRef): string | null {
  if (!props.messageId) {
    return null;
  }
  return attachmentContentUrl(props.messageId, file.id);
}

function onImageError(id: string): void {
  const next = new Set(failedIds.value);
  next.add(id);
  failedIds.value = next;
}

function bindPreview(id: string, el: unknown): void {
  if (el && typeof el === "object" && "showPreview" in el) {
    const handle = el as { showPreview: () => void };
    if (typeof handle.showPreview === "function") {
      previewHandles.set(id, handle);
      return;
    }
  }
  previewHandles.delete(id);
}

function inspect(file: OutboxFileRef): void {
  previewHandles.get(file.id)?.showPreview();
}

const previewFiles = computed(() => props.files.filter((file) => imageSrc(file) != null));
</script>

<template>
  <div v-if="files.length > 0" class="message-attachments">
    <div v-if="previewFiles.length > 0" class="message-attachments-preview">
      <NImageGroup>
        <NImage
          v-for="file in previewFiles"
          :key="file.id"
          :ref="(el) => bindPreview(file.id, el)"
          :src="imageSrc(file) ?? undefined"
          :alt="t('rooms.openAttachment', { name: file.originalName })"
          @error="onImageError(file.id)"
        />
      </NImageGroup>
    </div>
    <div class="message-attachments-files">
      <AttachmentFileChip
        v-for="file in files"
        :key="file.id"
        :name="file.originalName"
        :mime-type="file.mimeType"
        :byte-size="file.byteSize"
        :href="downloadHref(file)"
        :previewable="imageSrc(file) != null"
        :thumb-src="imageSrc(file)"
        @inspect="inspect(file)"
      />
    </div>
  </div>
</template>

<style scoped>
.message-attachments {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding-top: 4px;
}

.message-attachments-preview {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.message-attachments-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
</style>
