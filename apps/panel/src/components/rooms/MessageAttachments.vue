<script setup lang="ts">
import { NTag } from "naive-ui";
import { useI18n } from "vue-i18n";

import { attachmentContentUrl } from "@/api/files.api";
import { isPreviewImage } from "@/lib/message-file";
import { type OutboxFileRef } from "@/lib/outbox-files";

const props = defineProps<{
  messageId: string | null;
  files: OutboxFileRef[];
}>();

const { t } = useI18n();

function imageSrc(file: OutboxFileRef): string | null {
  if (!isPreviewImage(file.mimeType)) {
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
  if (isPreviewImage(file.mimeType) || !props.messageId) {
    return null;
  }
  return attachmentContentUrl(props.messageId, file.id);
}
</script>

<template>
  <div v-if="files.length > 0" class="message-attachments">
    <template v-for="file in files" :key="file.id">
      <img
        v-if="imageSrc(file)"
        class="message-attachment-image"
        :src="imageSrc(file) ?? undefined"
        :alt="file.originalName"
      />
      <a
        v-else-if="downloadHref(file)"
        class="message-attachment-link"
        :href="downloadHref(file) ?? undefined"
        :aria-label="t('rooms.downloadAttachment', { name: file.originalName })"
      >
        <NTag size="small" :bordered="false">{{ file.originalName }}</NTag>
      </a>
      <NTag v-else size="small" :bordered="false">{{ file.originalName }}</NTag>
    </template>
  </div>
</template>

<style scoped>
.message-attachments {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
  padding-top: 4px;
}

.message-attachment-image {
  display: block;
  max-width: 100%;
  max-height: 16rem;
  border-radius: 8px;
  object-fit: contain;
}

.message-attachment-link {
  color: inherit;
  text-decoration: none;
}
</style>
