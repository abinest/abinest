<script setup lang="ts">
import { type SystemSettings } from "@abinest/contracts";
import { NInputNumber, NRadio, NRadioGroup, NSpace, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import SettingsSwitch from "@/components/settings/SettingsSwitch.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const FIRST_HISTORY_COUNT = 5;
const FIRST_EXPIRY_DAYS = 90;

const classSwitches = [
  { field: "requireUppercase", label: "systemSettings.passwords.requireUppercase" },
  { field: "requireLowercase", label: "systemSettings.passwords.requireLowercase" },
  { field: "requireDigit", label: "systemSettings.passwords.requireDigit" },
  { field: "requireSymbol", label: "systemSettings.passwords.requireSymbol" },
] as const;

const { t } = useI18n();
const policy = useSettingsGroup("passwordPolicy", () => props.settings.passwordPolicy);
const { saving, save } = useSettingsSave(policy, {
  title: "systemSettings.passwords.complexityTitle",
  labels: {
    minLength: "systemSettings.passwords.minLength",
    ...Object.fromEntries(classSwitches.map((item) => [item.field, item.label])),
    historyCount: "systemSettings.passwords.history",
    expiryDays: "systemSettings.passwords.expiry",
  },
  format: formatChange,
});

const historyOn = computed(() => policy.values.value.historyCount !== 0);
const historyCount = computed(() => {
  const count = policy.values.value.historyCount;
  return Number.isNaN(count) ? null : count;
});

function limitHistory(on: boolean): void {
  policy.set(
    "historyCount",
    on ? props.settings.passwordPolicy.historyCount || FIRST_HISTORY_COUNT : 0,
  );
}

function setHistoryCount(count: number | null): void {
  // 0 means off here, so a cleared input needs a value the contract rejects.
  policy.set("historyCount", count ?? Number.NaN);
}

const expiryOn = computed(() => policy.values.value.expiryDays !== null);
const expiryDays = computed(() => {
  const days = policy.values.value.expiryDays;
  return days === null || Number.isNaN(days) ? null : days;
});

function limitExpiry(on: boolean): void {
  policy.set(
    "expiryDays",
    on ? (props.settings.passwordPolicy.expiryDays ?? FIRST_EXPIRY_DAYS) : null,
  );
}

function setExpiryDays(days: number | null): void {
  // `null` means never here, so a cleared input needs a value the contract rejects.
  policy.set("expiryDays", days ?? Number.NaN);
}

function formatChange(field: string, value: unknown): string | undefined {
  if (field === "historyCount" && value === 0) {
    return t("systemSettings.passwords.historyOff");
  }
  if (field === "expiryDays" && value === null) {
    return t("systemSettings.passwords.expiryNever");
  }
  return undefined;
}
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      divided
      :title="t('systemSettings.passwords.complexityTitle')"
      :description="t('systemSettings.passwords.complexityDescription')"
    >
      <SettingsField
        :label="t('systemSettings.passwords.minLength')"
        rule="minLength"
        :invalid="policy.invalidFields.value.has('minLength')"
      >
        <NInputNumber
          class="field-min-length"
          placeholder=""
          :value="policy.values.value.minLength"
          @update:value="policy.set('minLength', $event)"
        />
      </SettingsField>
      <SettingsSwitch
        v-for="item in classSwitches"
        :key="item.field"
        :label="t(item.label)"
        :value="policy.values.value[item.field]"
        @change="policy.set(item.field, $event)"
      />
      <NText class="passwords-note" depth="3" tag="p">
        {{ t("systemSettings.passwords.complexityNote") }}
      </NText>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.passwords.historyTitle')"
      :description="t('systemSettings.passwords.historyDescription')"
    >
      <SettingsField :label="t('systemSettings.passwords.history')">
        <NRadioGroup
          class="field-history-mode"
          name="passwords-history-mode"
          :value="historyOn"
          @update:value="limitHistory"
        >
          <NSpace>
            <NRadio :value="false">{{ t("systemSettings.passwords.historyOff") }}</NRadio>
            <NRadio :value="true">{{ t("systemSettings.passwords.historyOn") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <SettingsField
        v-if="historyOn"
        :label="t('systemSettings.passwords.historyCount')"
        rule="historyCount"
        :invalid="policy.invalidFields.value.has('historyCount')"
      >
        <NInputNumber
          class="field-history-count"
          placeholder=""
          :value="historyCount"
          @update:value="setHistoryCount"
        />
      </SettingsField>
      <NText class="passwords-note" depth="3" tag="p">
        {{ t("systemSettings.passwords.historyNote") }}
      </NText>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.passwords.expiryTitle')"
      :description="t('systemSettings.passwords.expiryDescription')"
    >
      <SettingsField :label="t('systemSettings.passwords.expiry')">
        <NRadioGroup
          class="field-expiry-mode"
          name="passwords-expiry-mode"
          :value="expiryOn"
          @update:value="limitExpiry"
        >
          <NSpace>
            <NRadio :value="false">{{ t("systemSettings.passwords.expiryNever") }}</NRadio>
            <NRadio :value="true">{{ t("systemSettings.passwords.expiryAfter") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <SettingsField
        v-if="expiryOn"
        :label="t('systemSettings.passwords.expiryDays')"
        rule="expiryDays"
        :invalid="policy.invalidFields.value.has('expiryDays')"
      >
        <NInputNumber
          class="field-expiry-days"
          placeholder=""
          :value="expiryDays"
          @update:value="setExpiryDays"
        />
      </SettingsField>
      <NText class="passwords-note" depth="3" tag="p">
        {{ t("systemSettings.passwords.expiryNote") }}
      </NText>
    </SettingsSection>
  </SettingsForm>
</template>

<style scoped>
.passwords-note {
  margin: 12px 0 0;
  max-width: 65ch;
}
</style>
