<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NAlert, NInputNumber } from "naive-ui";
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
  title: "systemSettings.signInProtection.title",
  labels: {
    maxFailedLogins: "systemSettings.signInProtection.maxFailedLogins",
    lockoutMinutes: "systemSettings.signInProtection.lockoutMinutes",
    maxFailedLoginsPerIp: "systemSettings.signInProtection.maxFailedLoginsPerIp",
    maxRegistrationsPerIp: "systemSettings.signInProtection.maxRegistrationsPerIp",
    maxFailedPasswordChanges: "systemSettings.signInProtection.maxFailedPasswordChanges",
  },
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.signInProtection.title')"
      :description="t('systemSettings.signInProtection.description')"
    >
      <NAlert class="sign-in-warning" type="warning">
        {{ t("systemSettings.signInProtection.warning") }}
      </NAlert>
      <SettingsFieldRow>
        <SettingsField
          :label="t('systemSettings.signInProtection.maxFailedLogins')"
          :hint="t('systemSettings.signInProtection.maxFailedLoginsHint')"
          rule="maxFailedLogins"
          :invalid="security.invalidFields.value.has('maxFailedLogins')"
        >
          <NInputNumber
            class="field-failed-logins"
            placeholder=""
            :value="security.values.value.maxFailedLogins"
            @update:value="security.set('maxFailedLogins', $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.signInProtection.lockoutMinutes')"
          :hint="t('systemSettings.signInProtection.lockoutMinutesHint')"
          rule="lockoutMinutes"
          :invalid="security.invalidFields.value.has('lockoutMinutes')"
        >
          <NInputNumber
            class="field-lockout-minutes"
            placeholder=""
            :value="security.values.value.lockoutMinutes"
            @update:value="security.set('lockoutMinutes', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
      <SettingsFieldRow>
        <SettingsField
          :label="t('systemSettings.signInProtection.maxFailedLoginsPerIp')"
          :hint="t('systemSettings.signInProtection.maxFailedLoginsPerIpHint')"
          rule="maxFailedLoginsPerIp"
          :invalid="security.invalidFields.value.has('maxFailedLoginsPerIp')"
        >
          <NInputNumber
            class="field-failed-logins-per-ip"
            placeholder=""
            :value="security.values.value.maxFailedLoginsPerIp"
            @update:value="security.set('maxFailedLoginsPerIp', $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.signInProtection.maxRegistrationsPerIp')"
          rule="maxRegistrationsPerIp"
          :invalid="security.invalidFields.value.has('maxRegistrationsPerIp')"
        >
          <NInputNumber
            class="field-registrations-per-ip"
            placeholder=""
            :value="security.values.value.maxRegistrationsPerIp"
            @update:value="security.set('maxRegistrationsPerIp', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
      <SettingsField
        :label="t('systemSettings.signInProtection.maxFailedPasswordChanges')"
        :hint="t('systemSettings.signInProtection.maxFailedPasswordChangesHint')"
        rule="maxFailedPasswordChanges"
        :invalid="security.invalidFields.value.has('maxFailedPasswordChanges')"
      >
        <NInputNumber
          class="field-failed-password-changes"
          placeholder=""
          :value="security.values.value.maxFailedPasswordChanges"
          @update:value="security.set('maxFailedPasswordChanges', $event)"
        />
      </SettingsField>
    </SettingsSection>
  </SettingsForm>
</template>

<style scoped>
.sign-in-warning {
  margin-bottom: 16px;
}
</style>
