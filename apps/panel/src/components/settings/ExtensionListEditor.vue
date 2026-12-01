<script setup lang="ts">
import { XIcon } from "@lucide/vue";
import { NButton, NFlex, NInput } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { type z } from "zod";

import SettingsField from "@/components/settings/SettingsField.vue";

const props = defineProps<{
  entries: string[];
  disabled: boolean;
  normalize: (typed: string) => string;
  schema: z.ZodType<string>;
  max: number;
  /** Locale keys. `remove` receives the entry as `{entry}`. */
  messages: { label: string; hint: string; placeholder: string; add: string; remove: string };
  /** Keys under `systemSettings.validation`. */
  rules: { empty: string; entry: string; max: string };
}>();

const emit = defineEmits<{ change: [entries: string[]] }>();

const { t } = useI18n();
const entry = ref("");
const rejection = ref<"entry" | "max" | null>(null);

const rule = computed(() => {
  if (rejection.value) {
    return props.rules[rejection.value];
  }
  return props.entries.length === 0 ? props.rules.empty : undefined;
});

function onInput(value: string): void {
  entry.value = value;
  rejection.value = null;
}

function add(): void {
  const next = props.normalize(entry.value);
  if (next === "" || props.disabled) {
    return;
  }
  if (!props.schema.safeParse(next).success) {
    rejection.value = "entry";
    return;
  }
  if (!props.entries.includes(next)) {
    if (props.entries.length >= props.max) {
      rejection.value = "max";
      return;
    }
    emit("change", [...props.entries, next]);
  }
  entry.value = "";
  rejection.value = null;
}

function remove(removed: string): void {
  rejection.value = null;
  emit(
    "change",
    props.entries.filter((item) => item !== removed),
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
    :label="t(messages.label)"
    :hint="t(messages.hint)"
    :rule="rule"
    :invalid="rule !== undefined"
  >
    <NFlex class="extension-editor" vertical :size="8">
      <NFlex v-if="entries.length > 0" class="extension-list" :size="8">
        <NButton
          v-for="item in entries"
          :key="item"
          class="extension-item"
          size="small"
          secondary
          icon-placement="right"
          :disabled="disabled"
          :aria-label="t(messages.remove, { entry: item })"
          @click="remove(item)"
        >
          {{ item }}
          <template #icon><XIcon :size="12" /></template>
        </NButton>
      </NFlex>
      <NFlex :size="8" :wrap="false">
        <NInput
          class="field-extension"
          :value="entry"
          :disabled="disabled"
          :placeholder="t(messages.placeholder)"
          :input-props="{ autocapitalize: 'off', autocomplete: 'off', spellcheck: false }"
          :aria-label="t(messages.label)"
          @update:value="onInput"
          @keydown.enter="onEnter"
        />
        <NButton class="extension-add" :disabled="disabled || entry.trim() === ''" @click="add">
          {{ t(messages.add) }}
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
