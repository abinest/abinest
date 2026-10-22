<script setup lang="ts">
import { CheckIcon, CircleAlertIcon, LoaderCircleIcon } from "@lucide/vue";
import { NButton, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  status: "loading" | "success" | "failed";
  errorCode?: string | null;
}>();

const emit = defineEmits<{ retry: [] }>();

const { t } = useI18n();

const errorText = computed(() => {
  if (props.status !== "failed" || !props.errorCode) {
    return "";
  }
  return t(`errors.${props.errorCode}`);
});

function onRetry(): void {
  emit("retry");
}
</script>

<template>
  <span
    v-if="status === 'loading'"
    class="delivery-mark"
    role="status"
    :aria-label="t('rooms.deliveryLoading')"
  >
    <LoaderCircleIcon class="delivery-icon" :size="14" aria-hidden="true" />
  </span>
  <span
    v-else-if="status === 'success'"
    class="delivery-mark"
    :aria-label="t('rooms.deliverySuccess')"
  >
    <CheckIcon class="delivery-icon" :size="14" aria-hidden="true" />
  </span>
  <span v-else class="delivery-mark" role="group" :aria-label="t('rooms.deliveryFailed')">
    <CircleAlertIcon class="delivery-icon" :size="14" aria-hidden="true" />
    <NText v-if="errorText" class="delivery-error" type="error">{{ errorText }}</NText>
    <NButton text size="tiny" @click="onRetry">{{ t("rooms.retrySend") }}</NButton>
  </span>
</template>

<style scoped>
.delivery-mark {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  max-width: 16rem;
}

.delivery-mark[role="status"] {
  width: 14px;
  height: 14px;
  overflow: hidden;
  justify-content: center;
}

.delivery-icon {
  display: block;
  flex-shrink: 0;
}

.delivery-mark[role="status"] .delivery-icon {
  animation: delivery-spin 1s linear infinite;
}

@keyframes delivery-spin {
  to {
    transform: rotate(360deg);
  }
}

.delivery-error {
  min-width: 0;
}
</style>
