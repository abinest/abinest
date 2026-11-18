<script setup lang="ts">
import { NButton, NCard, NCheckbox, NFlex, NInput, NModal, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { canConfirmUninstall } from "@/lib/plugin-filter";

const props = defineProps<{
  show: boolean;
  pluginId: string;
  loading: boolean;
  error: string | null;
}>();

const emit = defineEmits<{
  "update:show": [show: boolean];
  confirm: [purgeData: boolean];
}>();

const { t } = useI18n();

// The parent clears the id on close; keep the last one so the title does not blank during the leave transition.
const displayId = ref(props.pluginId);
watch(
  () => props.pluginId,
  (id) => {
    if (id !== "") {
      displayId.value = id;
    }
  },
);

const purgeData = ref(false);
const typed = ref("");

watch(
  () => props.show,
  (show) => {
    if (show) {
      purgeData.value = false;
      typed.value = "";
    }
  },
);

const canConfirm = computed(() =>
  canConfirmUninstall(props.pluginId, purgeData.value, typed.value),
);

function close(): void {
  emit("update:show", false);
}
</script>

<template>
  <NModal
    :show="show"
    :mask-closable="!loading"
    :close-on-esc="!loading"
    @update:show="emit('update:show', $event)"
  >
    <NCard
      class="uninstall-card"
      role="dialog"
      aria-modal="true"
      :title="t('plugins.uninstallTitle', { id: displayId })"
    >
      <NFlex vertical :size="12">
        <NText>{{ t("plugins.uninstallBody") }}</NText>
        <NText depth="3">{{ t("plugins.uninstallKept") }}</NText>
        <NText v-if="!purgeData" depth="3">{{ t("plugins.uninstallDbKept") }}</NText>
        <NCheckbox v-model:checked="purgeData" :disabled="loading">
          {{ t("plugins.purgeOption") }}
        </NCheckbox>
        <template v-if="purgeData">
          <NText type="warning">{{ t("plugins.purgeWarning") }}</NText>
          <NFlex vertical :size="4">
            <NText depth="3">{{ t("plugins.purgeConfirmLabel", { id: displayId }) }}</NText>
            <NInput
              v-model:value="typed"
              :disabled="loading"
              :input-props="{
                autocomplete: 'off',
                'aria-label': t('plugins.purgeConfirmLabel', { id: displayId }),
              }"
            />
          </NFlex>
        </template>
        <NText v-if="error" type="error">{{ error }}</NText>
      </NFlex>
      <template #footer>
        <NFlex justify="end">
          <NButton :disabled="loading" @click="close">{{ t("plugins.cancel") }}</NButton>
          <NButton
            type="error"
            :loading="loading"
            :disabled="!canConfirm"
            @click="emit('confirm', purgeData)"
          >
            {{ t("plugins.confirm") }}
          </NButton>
        </NFlex>
      </template>
    </NCard>
  </NModal>
</template>

<style scoped>
.uninstall-card {
  width: min(32rem, calc(100vw - 2rem));
}
</style>
