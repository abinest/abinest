<script setup lang="ts">
import { settingLogLevelSchema, type SystemSettings } from "@abinest/contracts";
import { NSelect } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const { t } = useI18n();
const diagnostics = useSettingsGroup("diagnostics", () => props.settings.diagnostics);
const { saving, save } = useSettingsSave(diagnostics, {
  title: "systemSettings.diagnostics.title",
  labels: {
    logLevel: "systemSettings.diagnostics.logLevel",
  },
  format: (_field, value) =>
    t(
      value === null
        ? "systemSettings.diagnostics.serverDefault"
        : `systemSettings.diagnostics.levels.${String(value)}`,
    ),
});

// NSelect reads `null` as "nothing selected", so the server default needs its own value.
const SERVER_DEFAULT = "default";

const options = computed(() => [
  { label: t("systemSettings.diagnostics.serverDefault"), value: SERVER_DEFAULT },
  ...settingLogLevelSchema.options.map((level) => ({
    label: t(`systemSettings.diagnostics.levels.${level}`),
    value: level,
  })),
]);

const selected = computed(() => diagnostics.values.value.logLevel ?? SERVER_DEFAULT);

function select(value: string): void {
  const level = settingLogLevelSchema.safeParse(value);
  diagnostics.set("logLevel", level.success ? level.data : null);
}
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.diagnostics.title')"
      :description="t('systemSettings.diagnostics.description')"
    >
      <SettingsField
        :label="t('systemSettings.diagnostics.logLevel')"
        :hint="
          selected === SERVER_DEFAULT
            ? t('systemSettings.diagnostics.defaultHint')
            : t('systemSettings.diagnostics.overrideHint')
        "
      >
        <NSelect
          class="field-log-level"
          :value="selected"
          :options="options"
          :aria-label="t('systemSettings.diagnostics.logLevel')"
          @update:value="select"
        />
      </SettingsField>
    </SettingsSection>
  </SettingsForm>
</template>
