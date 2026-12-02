<script setup lang="ts">
import { NButton, NFlex, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

defineProps<{
  dirty: boolean;
  invalid: boolean;
  saving: boolean;
  error: string | null;
  /** Context for the actions, such as what Save covers or why one is off. */
  note?: string;
}>();

defineSlots<{ actions?(): unknown }>();

const { t } = useI18n();
</script>

<template>
  <NFlex vertical :size="8">
    <NText v-if="error" class="settings-save-error" type="error">{{ error }}</NText>
    <NFlex align="center" justify="space-between" :size="12">
      <NText class="settings-footer-note" depth="3">{{ note }}</NText>
      <NFlex class="settings-footer-actions" align="center" justify="end" :size="8">
        <slot name="actions" />
        <NButton
          class="settings-save"
          attr-type="submit"
          type="primary"
          :loading="saving"
          :disabled="!dirty || invalid"
        >
          {{ t("common.save") }}
        </NButton>
      </NFlex>
    </NFlex>
  </NFlex>
</template>

<style scoped>
.settings-footer-note {
  flex: 1 1 14rem;
  min-width: 0;
}

.settings-footer-actions {
  margin-left: auto;
}
</style>
