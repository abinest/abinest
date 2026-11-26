<script setup lang="ts">
import { NFormItem } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  label: string;
  /** Help text under the control. Replaced by the validation message while invalid. */
  hint?: string;
  /** Locale key under `systemSettings.validation`. */
  rule?: string;
  invalid?: boolean;
}>();

const { t } = useI18n();

const feedback = computed(() =>
  props.invalid && props.rule ? t(`systemSettings.validation.${props.rule}`) : props.hint,
);
</script>

<template>
  <NFormItem
    :label="props.label"
    :feedback="feedback"
    :validation-status="props.invalid ? 'error' : undefined"
  >
    <slot />
  </NFormItem>
</template>
