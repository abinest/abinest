<script setup lang="ts">
import {
  allowedExtensionSchema,
  type SystemSettings,
  UPLOAD_MAX_ALLOWED_EXTENSIONS,
} from "@abinest/contracts";
import { NAlert, NInputNumber, NRadio, NRadioGroup, NSpace, NText } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import ExtensionListEditor from "@/components/settings/ExtensionListEditor.vue";
import SettingsField from "@/components/settings/SettingsField.vue";
import SettingsForm from "@/components/settings/SettingsForm.vue";
import SettingsSection from "@/components/settings/SettingsSection.vue";
import { useSettingsGroup } from "@/composables/useSettingsGroup";
import { useSettingsSave } from "@/composables/useSettingsSave";

const props = defineProps<{ settings: SystemSettings }>();

const BYTES_PER_MIB = 1_048_576;
const FIRST_ATTACHMENT_LIMIT = 10;

const { t } = useI18n();
const files = useSettingsGroup("files", () => props.settings.files);
const { saving, save } = useSettingsSave(files, {
  title: "systemSettings.tabs.files",
  labels: {
    maxByteSize: "systemSettings.files.maxSize",
    maxAttachments: "systemSettings.files.maxAttachments",
    allowedExtensions: "systemSettings.files.types",
  },
  format: formatChange,
});

// Rounded for display only; the draft keeps the exact bytes until the admin types a new size.
const sizeInMib = computed(() => {
  // A cleared input puts `null` in the draft, which the contract type leaves out.
  const bytes = files.values.value.maxByteSize as number | null;
  return bytes === null ? null : Math.round((bytes / BYTES_PER_MIB) * 100) / 100;
});

function setSize(mib: number | null): void {
  files.set("maxByteSize", mib === null ? null : Math.round(mib * BYTES_PER_MIB));
}

const attachmentsLimited = computed(() => files.values.value.maxAttachments !== null);
const attachmentLimit = computed(() => {
  const limit = files.values.value.maxAttachments;
  return Number.isNaN(limit) ? null : limit;
});

function limitAttachments(limited: boolean): void {
  files.set(
    "maxAttachments",
    limited ? (props.settings.files.maxAttachments ?? FIRST_ATTACHMENT_LIMIT) : null,
  );
}

function setAttachmentLimit(limit: number | null): void {
  // `null` means no limit here, so a cleared input needs a value the contract rejects.
  files.set("maxAttachments", limit ?? Number.NaN);
}

const extensionMessages = {
  label: "systemSettings.files.extensions",
  hint: "systemSettings.files.extensionsHint",
  placeholder: "systemSettings.files.extensionPlaceholder",
  add: "systemSettings.files.addExtension",
  remove: "systemSettings.files.removeExtension",
};
const extensionRules = { empty: "extensionEmpty", entry: "extensionEntry", max: "extensionMax" };

function normalizeExtension(typed: string): string {
  return typed.trim().toLowerCase().replace(/^\./, "");
}

const extensions = computed(() => files.values.value.allowedExtensions);
let lastList: string[] | null = null;

function limitTypes(limited: boolean): void {
  if (!limited) {
    lastList = extensions.value;
    files.set("allowedExtensions", null);
    return;
  }
  files.set("allowedExtensions", lastList ?? props.settings.files.allowedExtensions ?? []);
}

function formatChange(field: string, value: unknown): string | undefined {
  if (field === "maxByteSize" && typeof value === "number") {
    return String(Math.round((value / BYTES_PER_MIB) * 100) / 100);
  }
  if (field === "maxAttachments" && value === null) {
    return t("systemSettings.files.attachmentsUnlimited");
  }
  if (field === "allowedExtensions" && value === null) {
    return t("systemSettings.files.typesAll");
  }
  return undefined;
}
</script>

<template>
  <SettingsForm :saving="saving" @save="save">
    <SettingsSection
      :title="t('systemSettings.files.limitsTitle')"
      :description="t('systemSettings.files.limitsDescription')"
    >
      <SettingsField
        :label="t('systemSettings.files.maxSize')"
        :hint="t('systemSettings.files.maxSizeHint')"
        rule="maxSize"
        :invalid="files.invalidFields.value.has('maxByteSize')"
      >
        <NInputNumber
          class="field-max-size"
          placeholder=""
          :value="sizeInMib"
          @update:value="setSize"
        />
      </SettingsField>
      <SettingsField :label="t('systemSettings.files.attachments')">
        <NRadioGroup
          class="field-attachments-mode"
          name="files-attachments-mode"
          :value="attachmentsLimited"
          @update:value="limitAttachments"
        >
          <NSpace>
            <NRadio :value="false">{{ t("systemSettings.files.attachmentsUnlimited") }}</NRadio>
            <NRadio :value="true">{{ t("systemSettings.files.attachmentsLimited") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <SettingsField
        v-if="attachmentsLimited"
        :label="t('systemSettings.files.maxAttachments')"
        rule="maxAttachments"
        :invalid="files.invalidFields.value.has('maxAttachments')"
      >
        <NInputNumber
          class="field-max-attachments"
          placeholder=""
          :value="attachmentLimit"
          @update:value="setAttachmentLimit"
        />
      </SettingsField>
    </SettingsSection>

    <SettingsSection
      divided
      :title="t('systemSettings.files.typesTitle')"
      :description="t('systemSettings.files.typesDescription')"
    >
      <SettingsField :label="t('systemSettings.files.types')">
        <NRadioGroup
          class="field-types-mode"
          name="files-types-mode"
          :value="extensions !== null"
          @update:value="limitTypes"
        >
          <NSpace>
            <NRadio :value="false">{{ t("systemSettings.files.typesAll") }}</NRadio>
            <NRadio :value="true">{{ t("systemSettings.files.typesListed") }}</NRadio>
          </NSpace>
        </NRadioGroup>
      </SettingsField>
      <NAlert v-if="extensions === null" class="files-any-type" type="warning">
        {{ t("systemSettings.files.anyTypeWarning") }}
      </NAlert>
      <ExtensionListEditor
        v-else
        :entries="extensions"
        :disabled="saving"
        :normalize="normalizeExtension"
        :schema="allowedExtensionSchema"
        :max="UPLOAD_MAX_ALLOWED_EXTENSIONS"
        :messages="extensionMessages"
        :rules="extensionRules"
        @change="files.set('allowedExtensions', $event)"
      />
      <NText class="files-name-check" depth="3" tag="p">
        {{ t("systemSettings.files.nameCheck") }}
      </NText>
    </SettingsSection>
  </SettingsForm>
</template>

<style scoped>
.files-name-check {
  margin: 12px 0 0;
  max-width: 65ch;
}
</style>
