<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { useI18n } from "vue-i18n";

import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const updates = useSettingsGroup("updates", () => props.settings.updates);
const { saving, save } = useSettingsSave(updates, {
  title: "systemSettings.updates.title",
  labels: {
    checkEnabled: "systemSettings.updates.check",
  },
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.updates.title')"
      :description="t('systemSettings.updates.description')"
    >
      <SettingsSwitch
        class="field-update-check"
        :label="t('systemSettings.updates.check')"
        :hint="t('systemSettings.updates.checkHint')"
        :value="updates.values.value.checkEnabled"
        :disabled="saving"
        @change="updates.set('checkEnabled', $event)"
      />
    </SettingsSection>
  </SettingsForm>
</template>
