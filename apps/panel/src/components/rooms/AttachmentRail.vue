<script setup lang="ts">
import { XIcon } from "@lucide/vue";
import { NButton } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import AttachmentFileChip from "@/components/rooms/AttachmentFileChip.vue";
import { type PendingFile } from "@/composables/usePendingFiles";

const props = defineProps<{ files: PendingFile[] }>();

const emit = defineEmits<{ remove: [clientKey: string] }>();

const { t } = useI18n();

const claiming = computed(() => props.files.some((file) => file.uploading));

function progressOf(file: PendingFile): number {
  return file.fileId != null ? 100 : file.progress;
}

function showProgress(file: PendingFile): boolean {
  return file.uploading || (claiming.value && file.fileId != null);
}

function progressLabel(file: PendingFile): string {
  return t("rooms.uploadingAttachment", {
    name: file.originalName,
    percent: progressOf(file),
  });
}
</script>

<template>
  <div v-if="files.length > 0" class="attachment-rail">
    <AttachmentFileChip
      v-for="file in files"
      :key="file.clientKey"
      :name="file.originalName"
      :mime-type="file.mimeType"
      :byte-size="file.byteSize"
      :thumb-src="file.previewUrl"
      :progress="showProgress(file) ? progressOf(file) : null"
      :progress-label="showProgress(file) ? progressLabel(file) : null"
    >
      <NButton
        class="attachment-rail-remove"
        quaternary
        circle
        size="tiny"
        :aria-label="t('rooms.removeAttachment', { name: file.originalName })"
        @click="emit('remove', file.clientKey)"
      >
        <XIcon :size="12" />
      </NButton>
    </AttachmentFileChip>
  </div>
</template>

<style scoped>
.attachment-rail {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.attachment-rail-remove {
  flex-shrink: 0;
}
</style>
