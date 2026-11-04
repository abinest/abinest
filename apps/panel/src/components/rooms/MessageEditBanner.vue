<script setup lang="ts">
import { PencilIcon, XIcon } from "@lucide/vue";
import { NButton, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

defineProps<{
  preview: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="message-edit-banner" role="status">
    <PencilIcon class="message-edit-banner__icon" :size="14" aria-hidden="true" />
    <div class="message-edit-banner__copy">
      <NText class="message-edit-banner__title" strong>{{ t("rooms.editing") }}</NText>
      <NText depth="3" class="message-edit-banner__preview">{{ preview }}</NText>
    </div>
    <NButton
      class="message-edit-banner__close"
      quaternary
      circle
      size="tiny"
      :disabled="disabled"
      :aria-label="t('rooms.cancelEdit')"
      @click="emit('cancel')"
    >
      <XIcon :size="14" />
    </NButton>
  </div>
</template>

<style scoped>
.message-edit-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  min-width: 0;
  padding: 0 8px 0 12px;
  background: color-mix(in srgb, var(--primary-color) 8%, transparent);
}

.message-edit-banner__icon {
  flex-shrink: 0;
  color: var(--primary-color);
}

.message-edit-banner__copy {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.message-edit-banner__title {
  flex-shrink: 0;
  font-size: 12px;
  letter-spacing: 0.01em;
  line-height: 1.2;
  color: var(--primary-color);
}

.message-edit-banner__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.2;
}

.message-edit-banner__close {
  flex-shrink: 0;
}
</style>
