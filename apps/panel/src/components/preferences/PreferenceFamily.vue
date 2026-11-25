<script setup lang="ts">
import {
  APPEARANCE_PREFERENCE_KEYS,
  NOTIFICATION_PREFERENCE_KEYS,
  NOTIFICATION_SOUND_IDS,
  PREFERENCE_KEYS,
  type AppearanceLocale,
  type AppearanceTheme,
  type NotificationPreferenceKey,
  type NotificationSoundId,
  type NotificationSoundMode,
  notificationSoundCatalog,
  type UpdatePreferencesInput,
  type UserPreferences,
  updatePreferencesSchema,
} from "@abinest/contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { NButton, NRadio, NRadioGroup, NSelect, NText, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { setLocale, type AppLocale } from "@/plugins/i18n";
import { useThemeStore } from "@/stores/theme.store";

const props = defineProps<{
  family: string;
  preferences: UserPreferences;
}>();

type PreferenceKey = (typeof PREFERENCE_KEYS)[number];

const { t, locale } = useI18n();
const message = useMessage();
const { messageFor } = useErrorMessage();
const queryClient = useQueryClient();
const theme = useThemeStore();

const writeError = ref<string | null>(null);
const previewError = ref<string | null>(null);
const pendingKey = ref<PreferenceKey | null>(null);
const previewing = ref<NotificationSoundId | null>(null);

const rows = computed(() => PREFERENCE_KEYS.filter((key) => familyOf(key) === props.family));

const soundOptions = computed(() =>
  notificationSoundCatalog.map((entry) => ({
    label: t(`notifications.sounds.${entry.id}`),
    value: entry.id,
  })),
);

const update = useMutation({
  mutationFn: (input: UpdatePreferencesInput) => preferencesApi.update(input),
  onSuccess: (next) => {
    writeError.value = null;
    queryClient.setQueryData(queryKeys.preferences, next);
    message.success(t("preferences.saved"));
  },
  onError: (error: unknown) => {
    writeError.value = messageFor(error);
  },
  onSettled: () => {
    pendingKey.value = null;
  },
});

function familyOf(key: string): string {
  const dot = key.indexOf(".");
  return dot === -1 ? key : key.slice(0, dot);
}

function labelFor(key: PreferenceKey): string {
  switch (key) {
    case APPEARANCE_PREFERENCE_KEYS.theme:
      return t("preferences.theme");
    case APPEARANCE_PREFERENCE_KEYS.locale:
      return t("preferences.language");
    case NOTIFICATION_PREFERENCE_KEYS.soundMode:
      return t("notifications.mode");
    case NOTIFICATION_PREFERENCE_KEYS.soundId:
      return t("notifications.generalSound");
    case NOTIFICATION_PREFERENCE_KEYS.mentionSoundId:
      return t("notifications.mentionSound");
    default:
      return key;
  }
}

function shown(key: PreferenceKey): string {
  const stored = props.preferences[key];
  if (typeof stored === "string") {
    return stored;
  }
  if (key === APPEARANCE_PREFERENCE_KEYS.theme) {
    return theme.mode;
  }
  if (key === APPEARANCE_PREFERENCE_KEYS.locale) {
    return locale.value;
  }
  return "";
}

function isSoundMode(value: string): value is NotificationSoundMode {
  return value === "ALL" || value === "MENTIONS" || value === "SILENT";
}

function isSoundId(value: string): value is NotificationSoundId {
  return (NOTIFICATION_SOUND_IDS as readonly string[]).includes(value);
}

function isTheme(value: string): value is AppearanceTheme {
  return value === "light" || value === "dark";
}

function isLocale(value: string): value is AppearanceLocale {
  return value === "en" || value === "tr";
}

function isModeKey(key: PreferenceKey): key is NotificationPreferenceKey {
  return key === NOTIFICATION_PREFERENCE_KEYS.soundMode;
}

function isSoundKey(key: PreferenceKey): boolean {
  return (
    key === NOTIFICATION_PREFERENCE_KEYS.soundId ||
    key === NOTIFICATION_PREFERENCE_KEYS.mentionSoundId
  );
}

function isThemeKey(key: PreferenceKey): boolean {
  return key === APPEARANCE_PREFERENCE_KEYS.theme;
}

function isLocaleKey(key: PreferenceKey): boolean {
  return key === APPEARANCE_PREFERENCE_KEYS.locale;
}

function applyLocal(key: PreferenceKey, value: string): void {
  if (key === APPEARANCE_PREFERENCE_KEYS.theme && isTheme(value)) {
    theme.set(value);
  }
  if (key === APPEARANCE_PREFERENCE_KEYS.locale && isLocale(value)) {
    setLocale(value satisfies AppLocale);
  }
}

function commit(key: PreferenceKey, value: string): void {
  const parsed = updatePreferencesSchema.safeParse({ [key]: value });
  if (!parsed.success || update.isPending.value) {
    return;
  }
  const previous = shown(key);
  writeError.value = null;
  pendingKey.value = key;
  applyLocal(key, value);
  update.mutate(parsed.data, {
    onError: () => {
      applyLocal(key, previous);
    },
  });
}

function onChoice(key: PreferenceKey, value: string | number | boolean): void {
  if (typeof value !== "string" || value === shown(key)) {
    return;
  }
  if (isModeKey(key) && !isSoundMode(value)) {
    return;
  }
  commit(key, value);
}

function onSound(key: PreferenceKey, value: string | number | null): void {
  if (typeof value !== "string" || !isSoundId(value) || value === shown(key)) {
    return;
  }
  commit(key, value);
}

function previewKey(key: PreferenceKey): void {
  const value = props.preferences[key];
  if (typeof value === "string" && isSoundId(value)) {
    preview(value);
  }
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

function soundId(key: PreferenceKey): NotificationSoundId | null {
  const value = props.preferences[key];
  return typeof value === "string" && isSoundId(value) ? value : null;
}
</script>

<template>
  <div class="preference-family">
    <div v-for="key in rows" :key="key" class="preference-family-row">
      <span class="preference-family-label">{{ labelFor(key) }}</span>

      <NRadioGroup
        v-if="isThemeKey(key)"
        class="preference-family-choices"
        :value="shown(key)"
        :name="key"
        :disabled="update.isPending.value"
        @update:value="onChoice(key, $event)"
      >
        <NRadio value="light">{{ t("theme.light") }}</NRadio>
        <NRadio value="dark">{{ t("theme.dark") }}</NRadio>
      </NRadioGroup>

      <NRadioGroup
        v-else-if="isLocaleKey(key)"
        class="preference-family-choices"
        :value="shown(key)"
        :name="key"
        :disabled="update.isPending.value"
        @update:value="onChoice(key, $event)"
      >
        <NRadio value="en">{{ t("preferences.locales.en") }}</NRadio>
        <NRadio value="tr">{{ t("preferences.locales.tr") }}</NRadio>
      </NRadioGroup>

      <NRadioGroup
        v-else-if="isModeKey(key)"
        class="preference-family-choices"
        :value="shown(key)"
        :name="key"
        :disabled="update.isPending.value"
        @update:value="onChoice(key, $event)"
      >
        <NRadio value="ALL">{{ t("notifications.modeAll") }}</NRadio>
        <NRadio value="MENTIONS">{{ t("notifications.modeMentions") }}</NRadio>
        <NRadio value="SILENT">{{ t("notifications.modeSilent") }}</NRadio>
      </NRadioGroup>

      <template v-else-if="isSoundKey(key) && soundId(key)">
        <NSelect
          class="preference-family-select"
          :value="soundId(key)"
          :options="soundOptions"
          :disabled="update.isPending.value"
          :loading="pendingKey === key"
          @update:value="onSound(key, $event)"
        />
        <NButton
          :loading="previewing === soundId(key)"
          :disabled="update.isPending.value"
          @click="previewKey(key)"
        >
          {{ t("notifications.preview") }}
        </NButton>
      </template>
    </div>

    <NText v-if="writeError" type="error">{{ writeError }}</NText>
    <NText v-if="previewError" type="error">{{ previewError }}</NText>
  </div>
</template>

<style scoped>
.preference-family-row {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 64px;
  padding: 12px 0;
  border-bottom: 1px solid var(--n-border-color);
}

.preference-family-label {
  flex: 0 0 12rem;
  font-weight: 500;
}

.preference-family-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

.preference-family-select {
  flex: 1 1 auto;
  min-width: 0;
  max-width: 16rem;
}

.preference-family-row :deep(.n-radio-group) {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
}

@media (max-width: 720px) {
  .preference-family-row {
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .preference-family-label {
    flex-basis: 100%;
  }

  .preference-family-select {
    max-width: none;
  }
}
</style>
