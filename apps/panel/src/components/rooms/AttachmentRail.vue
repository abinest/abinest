<script setup lang="ts">
import { XIcon } from "@lucide/vue";
import { NButton, NTag } from "naive-ui";
import { useI18n } from "vue-i18n";

import { type PendingFile } from "@/composables/usePendingFiles";

defineProps<{ files: PendingFile[] }>();

const emit = defineEmits<{ remove: [clientKey: string] }>();

const { t } = useI18n();
</script>

<template>
  <div v-if="files.length > 0" class="attachment-rail">
    <div
      v-for="file in files"
      :key="file.clientKey"
      class="attachment-rail-item"
      :class="{ 'attachment-rail-item--busy': file.uploading }"
    >
      <img
        v-if="file.previewUrl"
        class="attachment-rail-preview"
        :src="file.previewUrl"
        :alt="file.originalName"
      />
      <NTag v-else size="small" :bordered="false">{{ file.originalName }}</NTag>
      <NButton
        quaternary
        circle
        size="tiny"
        :aria-label="t('rooms.removeAttachment', { name: file.originalName })"
        @click="emit('remove', file.clientKey)"
      >
        <XIcon :size="12" />
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.attachment-rail {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.attachment-rail-item {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
}

.attachment-rail-item--busy {
  opacity: 0.6;
}

.attachment-rail-preview {
  display: block;
  max-width: 8rem;
  max-height: 4.5rem;
  border-radius: 6px;
  object-fit: cover;
}
</style>
