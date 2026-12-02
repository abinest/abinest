<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NInputNumber } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFieldRow from "@/components/settings/SettingsFieldRow.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const security = useSettingsGroup("security", () => props.settings.security);
const { saving, save } = useSettingsSave(security, {
  title: "systemSettings.auth.title",
  labels: {
    sessionTtlDays: "systemSettings.auth.ttlDays",
    sessionIdleHours: "systemSettings.auth.idleHours",
  },
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.auth.title')"
      :description="t('systemSettings.auth.description')"
    >
      <SettingsFieldRow>
        <SettingsField
          :label="t('systemSettings.auth.ttlDays')"
          :hint="t('systemSettings.auth.ttlDaysHint')"
          rule="ttlDays"
          :invalid="security.invalidFields.value.has('sessionTtlDays')"
        >
          <NInputNumber
            class="field-ttl-days"
            placeholder=""
            :value="security.values.value.sessionTtlDays"
            @update:value="security.set('sessionTtlDays', $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.auth.idleHours')"
          :hint="t('systemSettings.auth.idleHoursHint')"
          rule="idleHours"
          :invalid="security.invalidFields.value.has('sessionIdleHours')"
        >
          <NInputNumber
            class="field-idle-hours"
            placeholder=""
            :value="security.values.value.sessionIdleHours"
            @update:value="security.set('sessionIdleHours', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
    </SettingsSection>
  </SettingsForm>
</template>
