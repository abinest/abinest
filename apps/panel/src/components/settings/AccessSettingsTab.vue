<script setup lang="ts">
import {
  allowedEmailDomainSchema,
  joinTokenDurationSchema,
  MAX_ALLOWED_EMAIL_DOMAINS,
  projectCreationModeSchema,
  registrationModeSchema,
  type SystemSettings,
} from "@abinest/contracts";
import { NRadio, NRadioGroup, NSelect, NSpace, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ExtensionListEditor from "@/components/settings/ExtensionListEditor.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const access = useSettingsGroup("access", () => props.settings.access);
const { saving, save } = useSettingsSave(access, {
  title: "systemSettings.tabs.access",
  labels: {
    registration: "systemSettings.access.registration",
    allowedEmailDomains: "systemSettings.access.domains",
    projectCreation: "systemSettings.access.projectCreation",
    maxJoinLinkDuration: "systemSettings.access.maxDuration",
  },
  format: formatChange,
});

const registrationLabels = {
  open: "systemSettings.access.registrationOpen",
  invitation: "systemSettings.access.registrationInvitation",
  closed: "systemSettings.access.registrationClosed",
};
const projectCreationLabels = {
  everyone: "systemSettings.access.projectEveryone",
  admins: "systemSettings.access.projectAdmins",
};
const durationLabels = {
  unlimited: "projects.durationUnlimited",
  "30d": "projects.duration30d",
  "7d": "projects.duration7d",
  "1d": "projects.duration1d",
  "1h": "projects.duration1h",
};

const durationOptions = computed(() =>
  joinTokenDurationSchema.options.map((value) => ({ value, label: t(durationLabels[value]) })),
);

const domainMessages = {
  label: "systemSettings.access.domainList",
  hint: "systemSettings.access.domainHint",
  placeholder: "systemSettings.access.domainPlaceholder",
  add: "systemSettings.access.addDomain",
  remove: "systemSettings.access.removeDomain",
};
const domainRules = { empty: "domainEmpty", entry: "domainEntry", max: "domainMax" };

function normalizeDomain(typed: string): string {
  return typed.trim().toLowerCase().replace(/^@/, "");
}

const domains = computed(() => access.values.value.allowedEmailDomains);
let lastList: string[] | null = null;

function limitDomains(limited: boolean): void {
  if (!limited) {
    lastList = domains.value;
    access.set("allowedEmailDomains", null);
    return;
  }
  access.set("allowedEmailDomains", lastList ?? props.settings.access.allowedEmailDomains ?? []);
}

function formatChange(field: string, value: unknown): string | undefined {
  if (field === "allowedEmailDomains") {
    return value === null ? t("systemSettings.access.domainsAll") : undefined;
  }
  const options: Record<string, Record<string, string>> = {
    registration: registrationLabels,
    projectCreation: projectCreationLabels,
    maxJoinLinkDuration: durationLabels,
  };
  const key = options[field]?.[String(value)];
  return key === undefined ? undefined : t(key);
}
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.access.registrationTitle')"
      :description="t('systemSettings.access.registrationDescription')"
    >
      <SettingsField :label="t('systemSettings.access.registration')">
        <NRadioGroup
          class="field-registration"
          name="access-registration"
          :value="access.values.value.registration"
          @update:value="access.set('registration', $event)"
        >
          <NSpace>
            <NRadio v-for="mode in registrationModeSchema.options" :key="mode" :value="mode">
              {{ t(registrationLabels[mode]) }}
            </NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <NText class="access-note" depth="3" tag="p">
        {{ t("systemSettings.access.registrationNote") }}
      </NText>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.access.domainsTitle')"
      :description="t('systemSettings.access.domainsDescription')"
    >
      <SettingsField :label="t('systemSettings.access.domains')">
        <NRadioGroup
          class="field-domains-mode"
          name="access-domains-mode"
          :value="domains !== null"
          @update:value="limitDomains"
        >
          <NSpace>
            <NRadio :value="false">{{ t("systemSettings.access.domainsAll") }}</NRadio>
            <NRadio :value="true">{{ t("systemSettings.access.domainsListed") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <ExtensionListEditor
        v-if="domains !== null"
        class="access-domains"
        :entries="domains"
        :disabled="saving"
        :normalize="normalizeDomain"
        :schema="allowedEmailDomainSchema"
        :max="MAX_ALLOWED_EMAIL_DOMAINS"
        :messages="domainMessages"
        :rules="domainRules"
        @change="access.set('allowedEmailDomains', $event)"
      />
      <NText class="access-note" depth="3" tag="p">
        {{ t("systemSettings.access.verificationNote") }}
      </NText>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.access.projectsTitle')"
      :description="t('systemSettings.access.projectsDescription')"
    >
      <SettingsField :label="t('systemSettings.access.projectCreation')">
        <NRadioGroup
          class="field-project-creation"
          name="access-project-creation"
          :value="access.values.value.projectCreation"
          @update:value="access.set('projectCreation', $event)"
        >
          <NSpace>
            <NRadio v-for="mode in projectCreationModeSchema.options" :key="mode" :value="mode">
              {{ t(projectCreationLabels[mode]) }}
            </NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.access.linksTitle')"
      :description="t('systemSettings.access.linksDescription')"
    >
      <SettingsField
        :label="t('systemSettings.access.maxDuration')"
        :hint="t('systemSettings.access.maxDurationHint')"
      >
        <NSelect
          class="field-max-duration"
          :value="access.values.value.maxJoinLinkDuration"
          :options="durationOptions"
          :aria-label="t('systemSettings.access.maxDuration')"
          @update:value="access.set('maxJoinLinkDuration', $event)"
        />
      </SettingsField>
    </SettingsSection>
  </SettingsForm>
</template>

<style scoped>
.access-note {
  margin: 0;
  max-width: 65ch;
}
</style>
