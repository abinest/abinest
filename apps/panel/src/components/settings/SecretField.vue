<script setup lang="ts">
import { type SecretState } from "@abinest/contracts";
import { NButton, NFlex, NFormItem, NInput, NTag } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
  label: string;
  state: SecretState["state"];
  /** False when the server has no `SETTINGS_ENCRYPTION_KEY`. */
  writable: boolean;
  /** The typed replacement, `null` when marked for removal, `undefined` to keep. */
  draft: string | null | undefined;
  invalid?: boolean;
}>();

const emit = defineEmits<{ change: [value: string | null | undefined] }>();

const { t } = useI18n();

const removing = computed(() => props.draft === null);

const stateType = computed(() => {
  if (props.state === "set") {
    return "success";
  }
  return props.state === "unreadable" ? "warning" : "default";
});

const note = computed(() => {
  if (props.invalid) {
    return t("systemSettings.validation.secret");
  }
  if (!props.writable) {
    return t("systemSettings.secret.keyMissing");
  }
  if (removing.value) {
    return t("systemSettings.secret.willRemove");
  }
  return t(`systemSettings.secret.hint.${props.state}`);
});
</script>

<template>
  <NFormItem
    class="secret-field"
    :label="props.label"
    :feedback="note"
    :validation-status="props.invalid ? 'error' : undefined"
  >
    <NFlex class="secret-field-row" align="center" :size="8">
      <NInput
        class="secret-field-input"
        type="password"
        placeholder=""
        :value="props.draft ?? ''"
        :disabled="!props.writable"
        :input-props="{ autocomplete: 'new-password', 'aria-label': props.label }"
        @update:value="emit('change', $event)"
      />
      <NTag class="secret-field-state" size="small" :bordered="false" :type="stateType">
        {{ t(`systemSettings.secret.state.${props.state}`) }}
      </NTag>
      <!-- Removing needs no encryption key, so it stays available without one. -->
      <NButton
        v-if="removing"
        class="secret-field-undo"
        size="small"
        @click="emit('change', undefined)"
      >
        {{ t("systemSettings.secret.undo") }}
      </NButton>
      <NButton
        v-else-if="props.state !== 'unset'"
        class="secret-field-remove"
        size="small"
        @click="emit('change', null)"
      >
        {{ t("systemSettings.secret.remove") }}
      </NButton>
    </NFlex>
  </NFormItem>
</template>

<style scoped>
.secret-field-row {
  width: 100%;
  min-width: 0;
}

.secret-field-input {
  flex: 1 1 11rem;
  min-width: 0;
}

.secret-field-state {
  flex: none;
}
</style>
