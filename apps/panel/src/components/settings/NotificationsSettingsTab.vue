<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NButton } from "naive-ui";
import { useI18n } from "vue-i18n";

import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const emit = defineEmits<{ openEmail: [] }>();

const { t } = useI18n();
const notifications = useSettingsGroup("notifications", () => props.settings.notifications);
const { saving, save } = useSettingsSave(notifications, {
  title: "systemSettings.notifications.title",
  labels: {
    emailEnabled: "systemSettings.notifications.email",
  },
});
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.notifications.title')"
      :description="t('systemSettings.notifications.description')"
    >
      <SettingsSwitch
        class="field-notification-email"
        :label="t('systemSettings.notifications.email')"
        :hint="
          settings.mail.enabled
            ? t('systemSettings.notifications.emailHint')
            : t('systemSettings.notifications.emailNeedsMail')
        "
        :value="notifications.values.value.emailEnabled"
        :disabled="!settings.mail.enabled || saving"
        @change="notifications.set('emailEnabled', $event)"
      >
        <NButton
          v-if="!settings.mail.enabled"
          class="settings-open-email"
          text
          type="primary"
          @click="emit('openEmail')"
        >
          {{ t("systemSettings.notifications.openEmail") }}
        </NButton>
      </SettingsSwitch>
    </SettingsSection>
  </SettingsForm>
</template>
