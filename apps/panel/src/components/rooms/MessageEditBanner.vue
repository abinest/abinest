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
    <div class="message-edit-banner__accent" aria-hidden="true" />
    <div class="message-edit-banner__icon" aria-hidden="true">
      <PencilIcon :size="14" />
    </div>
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
  gap: 10px;
  min-width: 0;
  padding: 8px 10px 8px 0;
  border-radius: 10px;
  background: color-mix(in srgb, var(--primary-color) 12%, transparent);
}

.message-edit-banner__accent {
  flex-shrink: 0;
  align-self: stretch;
  width: 3px;
  border-radius: 0 3px 3px 0;
}

.message-edit-banner__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 16%, transparent);
}

.message-edit-banner__copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.message-edit-banner__title {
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
  line-height: 1.3;
}

.message-edit-banner__close {
  flex-shrink: 0;
  opacity: 0.72;
}

.message-edit-banner__close:hover {
  opacity: 1;
}
</style>
