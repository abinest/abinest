<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NInput } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFooter from "@/components/settings/SettingsFooter.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const general = useSettingsGroup("general", () => props.settings.general);
const { dirty, invalid, saving, error, save } = useSettingsSave(general);
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.general.title')"
      :description="t('systemSettings.general.description')"
    >
      <SettingsField
        :label="t('systemSettings.general.appName')"
        rule="appName"
        :invalid="general.invalidFields.value.has('appName')"
      >
        <NInput
          class="field-app-name"
          placeholder=""
          :value="general.values.value.appName"
          @update:value="general.set('appName', $event)"
        />
      </SettingsField>
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="invalid" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
