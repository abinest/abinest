<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { useMutation } from "@tanstack/vue-query";
import { NButton, NFlex, NInput, NInputNumber, NText, useMessage } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import { systemApi } from "@/api/system.api";
import SecretField from "@/components/settings/SecretField.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsFieldRow from "@/components/settings/SettingsFieldRow.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";
import { useAuthStore } from "@/stores/auth.store";

const props = defineProps<{ settings: SystemSettings; secretsWritable: boolean }>();

const { t } = useI18n();
const message = useMessage();
const auth = useAuthStore();
const { messageFor } = useErrorMessage();

const mail = useSettingsGroup("mail", () => props.settings.mail);
const { dirty, saving, save } = useSettingsSave(mail, {
  title: "systemSettings.tabs.email",
  labels: {
    host: "systemSettings.email.host",
    port: "systemSettings.email.port",
    secure: "systemSettings.email.secure",
    user: "systemSettings.email.user",
    password: "systemSettings.email.password",
    enabled: "systemSettings.email.enabled",
    from: "systemSettings.email.from",
  },
});

const testError = ref<string | null>(null);
const test = useMutation({
  mutationFn: () => systemApi.sendTestMail(),
  onSuccess: () => {
    message.success(t("systemSettings.email.testSent", { email: auth.user?.email ?? "" }));
  },
  onError: (failure: unknown) => {
    testError.value = messageFor(failure);
  },
});

// The test uses what is stored, so unsaved edits would make its result misleading.
const canTest = computed(() => props.settings.mail.enabled && !dirty.value && !saving.value);

const footerNote = computed(() => {
  if (dirty.value) {
    return t("systemSettings.email.noteUnsaved");
  }
  return props.settings.mail.enabled
    ? t("systemSettings.email.noteTest", { email: auth.user?.email ?? "" })
    : t("systemSettings.email.noteOff");
});

function sendTest(): void {
  testError.value = null;
  test.mutate();
}
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.email.serverTitle')"
      :description="t('systemSettings.email.serverDescription')"
    >
      <SettingsFieldRow layout="wide-first">
        <SettingsField
          :label="t('systemSettings.email.host')"
          :hint="t('systemSettings.email.hostHint')"
          rule="host"
          :invalid="mail.invalidFields.value.has('host')"
        >
          <NInput
            class="field-mail-host"
            placeholder=""
            :value="mail.values.value.host ?? ''"
            @update:value="mail.set('host', $event === '' ? null : $event)"
          />
        </SettingsField>
        <SettingsField
          :label="t('systemSettings.email.port')"
          rule="port"
          :invalid="mail.invalidFields.value.has('port')"
        >
          <NInputNumber
            class="field-mail-port"
            placeholder=""
            :value="mail.values.value.port"
            :show-button="false"
            @update:value="mail.set('port', $event)"
          />
        </SettingsField>
      </SettingsFieldRow>
      <SettingsSwitch
        class="field-mail-secure"
        :label="t('systemSettings.email.secure')"
        :hint="t('systemSettings.email.secureHint')"
        :value="mail.values.value.secure"
        :disabled="saving"
        @change="mail.set('secure', $event)"
      />
      <SettingsFieldRow>
        <SettingsField
          :label="t('systemSettings.email.user')"
          :hint="t('systemSettings.email.userHint')"
          rule="user"
          :invalid="mail.invalidFields.value.has('user')"
        >
          <NInput
            class="field-mail-user"
            placeholder=""
            :value="mail.values.value.user"
            :input-props="{ autocomplete: 'off' }"
            @update:value="mail.set('user', $event)"
          />
        </SettingsField>
        <SecretField
          class="field-mail-password"
          :label="t('systemSettings.email.password')"
          :state="settings.mail.password.state"
          :writable="secretsWritable"
          :draft="mail.secrets.value.password"
          :invalid="mail.invalidFields.value.has('password')"
          @change="mail.setSecret('password', $event)"
        />
      </SettingsFieldRow>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.email.sendingTitle')"
      :description="t('systemSettings.email.sendingDescription')"
    >
      <SettingsSwitch
        class="field-mail-enabled"
        :label="t('systemSettings.email.enabled')"
        :value="mail.values.value.enabled"
        :disabled="saving"
        @change="mail.set('enabled', $event)"
      />
      <SettingsField
        :label="t('systemSettings.email.from')"
        :hint="t('systemSettings.email.fromHint')"
        rule="from"
        :invalid="mail.invalidFields.value.has('from')"
      >
        <NInput
          class="field-mail-from"
          placeholder=""
          :value="mail.values.value.from"
          @update:value="mail.set('from', $event)"
        />
      </SettingsField>

      <template #footer>
        <NFlex align="center" justify="space-between" :size="12">
          <NText class="settings-footer-note" depth="3">{{ footerNote }}</NText>
          <NFlex class="settings-footer-actions" align="center" justify="end" :size="8">
            <NText v-if="testError" class="settings-test-error" type="error">{{ testError }}</NText>
            <NButton
              class="settings-test-mail"
              :disabled="!canTest"
              :loading="test.isPending.value"
              @click="sendTest"
            >
              {{ t("systemSettings.email.sendTest") }}
            </NButton>
          </NFlex>
        </NFlex>
      </template>
    </SettingsSection>
  </SettingsForm>
</template>

<style scoped>
.settings-footer-note {
  flex: 1 1 14rem;
  min-width: 0;
}

.settings-footer-actions {
  margin-left: auto;
}
</style>
