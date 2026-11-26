<script setup lang="ts">
import { NSwitch, NText } from "naive-ui";

withDefaults(
  defineProps<{
    label: string;
    value: boolean;
    hint?: string;
    disabled?: boolean;
  }>(),
  { hint: undefined, disabled: undefined },
);

const emit = defineEmits<{ change: [value: boolean] }>();

defineSlots<{ default?(): unknown }>();
</script>

<template>
  <div class="settings-switch">
    <NSwitch
      class="settings-switch-control"
      :value="value"
      :disabled="disabled"
      :aria-label="label"
      @update:value="emit('change', $event)"
    />
    <div class="settings-switch-copy">
      <NText>{{ label }}</NText>
      <NText v-if="hint" class="settings-switch-hint" depth="3">{{ hint }}</NText>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.settings-switch {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 20px;
}

.settings-switch:last-child {
  margin-bottom: 4px;
}

.settings-switch-control {
  flex: none;
}

.settings-switch-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 0;
}

.settings-switch-hint {
  font-size: 12px;
  line-height: 1.4;
}
</style>
