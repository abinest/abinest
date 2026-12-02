<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings; configured: boolean }>();

const { t } = useI18n();
const calls = useSettingsGroup("calls", () => props.settings.calls);
const { saving, save } = useSettingsSave(calls, {
  title: "systemSettings.calls.title",
  labels: {
    enabled: "systemSettings.calls.enabled",
  },
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.calls.title')"
      :description="t('systemSettings.calls.description')"
    >
      <SettingsSwitch
        class="field-calls-enabled"
        :label="t('systemSettings.calls.enabled')"
        :hint="
          configured
            ? t('systemSettings.calls.enabledHint')
            : t('systemSettings.calls.needsLiveKit')
        "
        :value="configured && calls.values.value.enabled"
        :disabled="!configured || saving"
        @change="calls.set('enabled', $event)"
      />
    </SettingsSection>
  </SettingsForm>
</template>
