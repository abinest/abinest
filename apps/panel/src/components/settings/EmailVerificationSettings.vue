<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SettingsFooter from "@/components/settings/SettingsFooter.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const auth = useSettingsGroup("auth", () => props.settings.auth);
const { dirty, invalid, saving, error, save } = useSettingsSave(auth);

// Turning it off stays possible while mail is off; only turning it on needs mail.
const locked = computed(
  () => !props.settings.mail.enabled && !auth.values.value.emailVerificationRequired,
);
const hint = computed(() => {
  if (!props.settings.mail.enabled) {
    return auth.values.value.emailVerificationRequired
      ? t("systemSettings.auth.emailVerificationIdle")
      : t("systemSettings.auth.emailVerificationNeedsMail");
  }
  return t("systemSettings.auth.emailVerificationHint");
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.auth.emailVerificationTitle')"
      :description="t('systemSettings.auth.emailVerificationDescription')"
    >
      <SettingsSwitch
        class="field-email-verification"
        :label="t('systemSettings.auth.emailVerification')"
        :hint="hint"
        :value="auth.values.value.emailVerificationRequired"
        :disabled="locked || saving"
        @change="auth.set('emailVerificationRequired', $event)"
      />
      <template #footer>
        <SettingsFooter :dirty="dirty" :invalid="invalid" :saving="saving" :error="error" />
      </template>
    </SettingsSection>
  </SettingsForm>
</template>
