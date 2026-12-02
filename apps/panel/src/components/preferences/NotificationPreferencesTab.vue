<script setup lang="ts">
import { NOTIFICATION_PREFERENCE_KEYS, type UserPreferences } from "@abinest/contracts";
import { NRadio, NRadioGroup, NSpace } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsFooter from "@/components/preferences/SettingsFooter.vue";
import SoundField from "@/components/preferences/SoundField.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFieldRow from "@/components/settings/SettingsFieldRow.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { usePreferencesSave } from "@/composables/usePreferencesSave";

const props = defineProps<{ preferences: UserPreferences }>();

const {
  soundMode: SOUND_MODE,
  soundId: SOUND_ID,
  mentionSoundId: MENTION_SOUND_ID,
} = NOTIFICATION_PREFERENCE_KEYS;

const { t } = useI18n();

const { values, dirty, saving, error, set, save } = usePreferencesSave(() => ({
  [SOUND_MODE]: props.preferences[SOUND_MODE],
  [SOUND_ID]: props.preferences[SOUND_ID],
  [MENTION_SOUND_ID]: props.preferences[MENTION_SOUND_ID],
}));
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('preferences.sounds.title')"
      :description="t('preferences.sounds.description')"
    >
      <SettingsField :label="t('notifications.mode')">
        <NRadioGroup
          class="field-sound-mode"
          :name="SOUND_MODE"
          :value="values[SOUND_MODE]"
          @update:value="set(SOUND_MODE, $event)"
        >
          <NSpace>
            <NRadio value="ALL">{{ t("notifications.modeAll") }}</NRadio>
            <NRadio value="MENTIONS">{{ t("notifications.modeMentions") }}</NRadio>
            <NRadio value="SILENT">{{ t("notifications.modeSilent") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <SettingsFieldRow>
        <SoundField
          class="field-message-sound"
          :label="t('notifications.generalSound')"
          :value="values[SOUND_ID]"
          @change="set(SOUND_ID, $event)"
        />
        <SoundField
          class="field-mention-sound"
          :label="t('notifications.mentionSound')"
          :value="values[MENTION_SOUND_ID]"
          @change="set(MENTION_SOUND_ID, $event)"
        />
      </SettingsFieldRow>
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="false" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
