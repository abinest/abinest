<script setup lang="ts">
import { ReplyIcon, XIcon } from "@lucide/vue";
import { NButton, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

defineProps<{
  authorLabel: string;
  preview: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="message-quote-banner" role="status">
    <ReplyIcon class="message-quote-banner__icon" :size="14" aria-hidden="true" />
    <div class="message-quote-banner__copy">
      <NText class="message-quote-banner__title" strong>{{ t("rooms.quoting") }}</NText>
      <NText depth="3" class="message-quote-banner__preview">
        {{ authorLabel }}: {{ preview }}
      </NText>
    </div>
    <NButton
      class="message-quote-banner__close"
      quaternary
      circle
      size="tiny"
      :disabled="disabled"
      :aria-label="t('rooms.cancelQuote')"
      @click="emit('cancel')"
    >
      <XIcon :size="14" />
    </NButton>
  </div>
</template>

<style scoped>
.message-quote-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  min-width: 0;
  padding: 0 8px 0 12px;
  background: color-mix(in srgb, var(--primary-color) 8%, transparent);
}

.message-quote-banner__icon {
  flex-shrink: 0;
  color: var(--primary-color);
}

.message-quote-banner__copy {
  display: flex;
  flex: 1;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.message-quote-banner__title {
  flex-shrink: 0;
  font-size: 12px;
  letter-spacing: 0.01em;
  line-height: 1.2;
  color: var(--primary-color);
}

.message-quote-banner__preview {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 1.2;
}

.message-quote-banner__close {
  flex-shrink: 0;
}
</style>
