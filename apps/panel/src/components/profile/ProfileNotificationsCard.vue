<script setup lang="ts">
import {
  notificationSoundCatalog,
  type NotificationSoundId,
  type NotificationSoundMode,
  type UpdatePreferencesInput,
  updatePreferencesSchema,
} from "@app/contracts";
import { useMutation } from "@tanstack/vue-query";
import {
  NButton,
  NCard,
  NFlex,
  NFormItem,
  NRadio,
  NRadioGroup,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { authApi } from "@/api/auth.api";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const message = useMessage();
const { messageFor } = useErrorMessage();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const writeError = ref<string | null>(null);
const previewError = ref<string | null>(null);
const pendingField = ref<"mode" | "general" | "mention" | null>(null);
const previewing = ref<NotificationSoundId | null>(null);

const mode = computed(() => user.value?.preferences.notificationSound ?? "ALL");
const generalId = computed(() => user.value?.preferences.notificationSoundId ?? "pop");
const mentionId = computed(() => user.value?.preferences.mentionSoundId ?? "pop");

const soundOptions = computed(() =>
  notificationSoundCatalog.map((entry) => ({
    label: t(`notifications.sounds.${entry.id}`),
    value: entry.id,
  })),
);

const update = useMutation({
  mutationFn: (input: UpdatePreferencesInput) => authApi.updatePreferences(input),
  onSuccess: (next) => {
    writeError.value = null;
    auth.setUser(next);
    message.success(t("notifications.saved"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
  onSettled: () => {
    pendingField.value = null;
  },
});

function commit(field: "mode" | "general" | "mention", input: UpdatePreferencesInput): void {
  const parsed = updatePreferencesSchema.safeParse(input);
  if (!parsed.success || update.isPending.value) {
    return;
  }
  writeError.value = null;
  pendingField.value = field;
  update.mutate(parsed.data);
}

function isSoundMode(value: string | number | boolean): value is NotificationSoundMode {
  return value === "ALL" || value === "MENTIONS" || value === "SILENT";
}

function onMode(value: string | number | boolean): void {
  if (!isSoundMode(value) || value === mode.value) {
    return;
  }
  commit("mode", { notificationSound: value });
}

function onGeneral(value: NotificationSoundId): void {
  if (value === generalId.value) {
    return;
  }
  commit("general", { notificationSoundId: value });
}

function onMention(value: NotificationSoundId): void {
  if (value === mentionId.value) {
    return;
  }
  commit("mention", { mentionSoundId: value });
}

function preview(id: NotificationSoundId): void {
  previewError.value = null;
  const entry = notificationSoundCatalog.find((item) => item.id === id);
  if (!entry) {
    return;
  }
  const audio = new globalThis.Audio(entry.file);
  previewing.value = id;
  const fail = (): void => {
    if (previewing.value === id) {
      previewing.value = null;
    }
    previewError.value = t("notifications.previewFailed");
  };
  audio.addEventListener("error", fail);
  audio.addEventListener("ended", () => {
    if (previewing.value === id) {
      previewing.value = null;
    }
  });
  void audio.play().catch(fail);
}
</script>

<template>
  <NCard :title="t('notifications.title')">
    <NFlex vertical :size="16">
      <NFormItem :label="t('notifications.mode')" :show-feedback="false">
        <NRadioGroup
          :value="mode"
          name="notification-sound-mode"
          :disabled="update.isPending.value"
          @update:value="onMode"
        >
          <NFlex>
            <NRadio value="ALL">{{ t("notifications.modeAll") }}</NRadio>
            <NRadio value="MENTIONS">{{ t("notifications.modeMentions") }}</NRadio>
            <NRadio value="SILENT">{{ t("notifications.modeSilent") }}</NRadio>
          </NFlex>
        </NRadioGroup>
      </NFormItem>

      <NFormItem :label="t('notifications.generalSound')" :show-feedback="false">
        <NFlex class="notification-sound-row" align="center" :size="8">
          <NSelect
            class="notification-sound-select"
            :value="generalId"
            :options="soundOptions"
            :disabled="update.isPending.value"
            :loading="pendingField === 'general'"
            @update:value="onGeneral"
          />
          <NButton
            :loading="previewing === generalId"
            :disabled="update.isPending.value"
            @click="preview(generalId)"
          >
            {{ t("notifications.preview") }}
          </NButton>
        </NFlex>
      </NFormItem>

      <NFormItem :label="t('notifications.mentionSound')" :show-feedback="false">
        <NFlex class="notification-sound-row" align="center" :size="8">
          <NSelect
            class="notification-sound-select"
            :value="mentionId"
            :options="soundOptions"
            :disabled="update.isPending.value"
            :loading="pendingField === 'mention'"
            @update:value="onMention"
          />
          <NButton
            :loading="previewing === mentionId"
            :disabled="update.isPending.value"
            @click="preview(mentionId)"
          >
            {{ t("notifications.preview") }}
          </NButton>
        </NFlex>
      </NFormItem>

      <NText v-if="writeError" type="error">{{ writeError }}</NText>
      <NText v-if="previewError" type="error">{{ previewError }}</NText>
    </NFlex>
  </NCard>
</template>

<style scoped>
.notification-sound-row {
  width: 100%;
}

.notification-sound-select {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
