<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NInput, NInputNumber } from "naive-ui";
import { useI18n } from "vue-i18n";

import SecretField from "@/components/settings/SecretField.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFieldRow from "@/components/settings/SettingsFieldRow.vue";
import SettingsFooter from "@/components/settings/SettingsFooter.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings; secretsWritable: boolean }>();

const { t } = useI18n();
const plugins = useSettingsGroup("plugins", () => props.settings.plugins);
const { dirty, invalid, saving, error, save } = useSettingsSave(plugins);
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.plugins.title')"
      :description="t('systemSettings.plugins.description')"
    >
      <SettingsFieldRow layout="wide-first">
        <SettingsField
          :label="t('systemSettings.plugins.repo')"
          :hint="t('systemSettings.plugins.repoHint')"
          rule="repo"
          :invalid="plugins.invalidFields.value.has('registryRepo')"
        >
          <NInput
            class="field-registry-repo"
            placeholder=""
            :value="plugins.values.value.registryRepo"
            @update:value="plugins.set('registryRepo', $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.plugins.cacheTtl')"
          :hint="t('systemSettings.plugins.cacheTtlHint')"
          rule="cacheTtl"
          :invalid="plugins.invalidFields.value.has('registryCacheTtlSeconds')"
        >
          <NInputNumber
            class="field-cache-ttl"
            placeholder=""
            :value="plugins.values.value.registryCacheTtlSeconds"
            :show-button="false"
            @update:value="plugins.set('registryCacheTtlSeconds', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
      <SecretField
        class="field-registry-token"
        :label="t('systemSettings.plugins.token')"
        :state="settings.plugins.registryToken.state"
        :writable="secretsWritable"
        :draft="plugins.secrets.value.registryToken"
        :invalid="plugins.invalidFields.value.has('registryToken')"
        @change="plugins.setSecret('registryToken', $event)"
      />
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="invalid" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
