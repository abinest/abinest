<script setup lang="ts">
import {
  APPEARANCE_PREFERENCE_KEYS,
  type AppearanceLocale,
  type AppearanceTheme,
  type UserPreferences,
} from "@abinest/contracts";
import { NRadio, NRadioGroup, NSpace } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsFooter from "@/components/preferences/SettingsFooter.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { usePreferencesSave } from "@/composables/usePreferencesSave";
import { setLocale, type AppLocale } from "@/plugins/i18n";
import { useThemeStore } from "@/stores/theme.store";

const props = defineProps<{ preferences: UserPreferences }>();

const { theme: THEME, locale: LOCALE } = APPEARANCE_PREFERENCE_KEYS;

const { t, locale } = useI18n();
const theme = useThemeStore();

const { values, dirty, saving, error, set, save } = usePreferencesSave<{
  [THEME]: AppearanceTheme;
  [LOCALE]: AppearanceLocale;
}>(
  // A key that was never saved shows the choice this browser is already using.
  () => ({
    [THEME]: props.preferences[THEME] ?? theme.mode,
    [LOCALE]: props.preferences[LOCALE] ?? (locale.value as AppLocale),
  }),
  (saved) => {
    if (saved[THEME]) {
      theme.set(saved[THEME]);
    }
    if (saved[LOCALE]) {
      setLocale(saved[LOCALE]);
    }
  },
);
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('preferences.appearance.title')"
      :description="t('preferences.appearance.description')"
    >
      <SettingsField :label="t('preferences.theme')">
        <NRadioGroup
          class="field-theme"
          :name="THEME"
          :value="values[THEME]"
          @update:value="set(THEME, $event)"
        >
          <NSpace>
            <NRadio value="light">{{ t("theme.light") }}</NRadio>
            <NRadio value="dark">{{ t("theme.dark") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <SettingsField :label="t('preferences.language')">
        <NRadioGroup
          class="field-locale"
          :name="LOCALE"
          :value="values[LOCALE]"
          @update:value="set(LOCALE, $event)"
        >
          <NSpace>
            <NRadio value="en">{{ t("preferences.locales.en") }}</NRadio>
            <NRadio value="tr">{{ t("preferences.locales.tr") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="false" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
