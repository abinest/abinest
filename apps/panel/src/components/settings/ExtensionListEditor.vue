<script setup lang="ts">
import { allowedExtensionSchema, UPLOAD_MAX_ALLOWED_EXTENSIONS } from "@abinest/contracts";
import { XIcon } from "@lucide/vue";
import { NButton, NFlex, NInput } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

import SettingsField from "@/components/settings/SettingsField.vue";

const props = defineProps<{ extensions: string[]; disabled: boolean }>();

const emit = defineEmits<{ change: [extensions: string[]] }>();

const { t } = useI18n();
const entry = ref("");
const rejection = ref<"extensionEntry" | "extensionMax" | null>(null);

const rule = computed(
  () => rejection.value ?? (props.extensions.length === 0 ? "extensionEmpty" : undefined),
);

function onInput(value: string): void {
  entry.value = value;
  rejection.value = null;
}

function add(): void {
  const extension = entry.value.trim().toLowerCase().replace(/^\./, "");
  if (extension === "" || props.disabled) {
    return;
  }
  if (!allowedExtensionSchema.safeParse(extension).success) {
    rejection.value = "extensionEntry";
    return;
  }
  if (!props.extensions.includes(extension)) {
    if (props.extensions.length >= UPLOAD_MAX_ALLOWED_EXTENSIONS) {
      rejection.value = "extensionMax";
      return;
    }
    emit("change", [...props.extensions, extension]);
  }
  entry.value = "";
  rejection.value = null;
}

function remove(extension: string): void {
  rejection.value = null;
  emit(
    "change",
    props.extensions.filter((item) => item !== extension),
  );
}

function onEnter(event: KeyboardEvent): void {
  // Enter would otherwise submit the whole form; an IME uses it to confirm its own input.
  event.preventDefault();
  if (!event.isComposing) {
    add();
  }
}
</script>

<template>
  <SettingsField
    :label="t('systemSettings.files.extensions')"
    :hint="t('systemSettings.files.extensionsHint')"
    :rule="rule"
    :invalid="rule !== undefined"
  >
    <NFlex class="extension-editor" vertical :size="8">
      <NFlex v-if="extensions.length > 0" class="extension-list" :size="8">
        <NButton
          v-for="extension in extensions"
          :key="extension"
          class="extension-item"
          size="small"
          secondary
          icon-placement="right"
          :disabled="disabled"
          :aria-label="t('systemSettings.files.removeExtension', { extension })"
          @click="remove(extension)"
        >
          {{ extension }}
          <template #icon><XIcon :size="12" /></template>
        </NButton>
      </NFlex>
      <NFlex :size="8" :wrap="false">
        <NInput
          class="field-extension"
          :value="entry"
          :disabled="disabled"
          :placeholder="t('systemSettings.files.extensionPlaceholder')"
          :input-props="{ autocapitalize: 'off', autocomplete: 'off', spellcheck: false }"
          :aria-label="t('systemSettings.files.extensions')"
          @update:value="onInput"
          @keydown.enter="onEnter"
        />
        <NButton class="extension-add" :disabled="disabled || entry.trim() === ''" @click="add">
          {{ t("systemSettings.files.addExtension") }}
        </NButton>
      </NFlex>
    </NFlex>
  </SettingsField>
</template>

<style scoped>
.extension-editor {
  width: 100%;
  min-width: 0;
}

/* A list can hold 200 entries; Save has to stay within reach. */
.extension-list {
  max-height: 12rem;
  overflow-y: auto;
}
</style>
