<script setup lang="ts">
import { type NotificationSoundId, notificationSoundCatalog } from "@abinest/contracts";
import { NButton, NFlex, NSelect, NText } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";

const props = defineProps<{ label: string; value: NotificationSoundId }>();

const emit = defineEmits<{ change: [value: NotificationSoundId] }>();

const { t } = useI18n();

const playing = ref(false);
const failed = ref(false);

const options = computed(() =>
  notificationSoundCatalog.map((entry) => ({
    label: t(`notifications.sounds.${entry.id}`),
    value: entry.id,
  })),
);

function preview(): void {
  const entry = notificationSoundCatalog.find((item) => item.id === props.value);
  if (!entry) {
    return;
  }
  failed.value = false;
  playing.value = true;
  const audio = new globalThis.Audio(entry.file);
  const fail = (): void => {
    playing.value = false;
    failed.value = true;
  };
  audio.addEventListener("error", fail);
  audio.addEventListener("ended", () => {
    playing.value = false;
  });
  void audio.play().catch(fail);
}

function change(value: NotificationSoundId): void {
  failed.value = false;
  emit("change", value);
}
</script>

<template>
  <SettingsField :label="label">
    <NFlex class="sound-field" vertical :size="4">
      <NFlex :size="8" :wrap="false">
        <NSelect
          class="sound-field-select"
          :value="value"
          :options="options"
          @update:value="change"
        />
        <NButton class="sound-field-preview" :loading="playing" @click="preview">
          {{ t("notifications.preview") }}
        </NButton>
      </NFlex>
      <NText v-if="failed" type="error">{{ t("notifications.previewFailed") }}</NText>
    </NFlex>
  </SettingsField>
</template>

<style scoped>
.sound-field {
  width: 100%;
}

.sound-field-select {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
