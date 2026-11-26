<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NInputNumber } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFieldRow from "@/components/settings/SettingsFieldRow.vue";
import SettingsFooter from "@/components/settings/SettingsFooter.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const auth = useSettingsGroup("auth", () => props.settings.auth);
const { dirty, invalid, saving, error, save } = useSettingsSave(auth);
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.auth.title')"
      :description="t('systemSettings.auth.description')"
    >
      <SettingsFieldRow>
        <SettingsField
          :label="t('systemSettings.auth.ttlDays')"
          :hint="t('systemSettings.auth.ttlDaysHint')"
          rule="ttlDays"
          :invalid="auth.invalidFields.value.has('sessionTtlDays')"
        >
          <NInputNumber
            class="field-ttl-days"
            placeholder=""
            :value="auth.values.value.sessionTtlDays"
            @update:value="auth.set('sessionTtlDays', $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.auth.idleHours')"
          :hint="t('systemSettings.auth.idleHoursHint')"
          rule="idleHours"
          :invalid="auth.invalidFields.value.has('sessionIdleHours')"
        >
          <NInputNumber
            class="field-idle-hours"
            placeholder=""
            :value="auth.values.value.sessionIdleHours"
            @update:value="auth.set('sessionIdleHours', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="invalid" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
