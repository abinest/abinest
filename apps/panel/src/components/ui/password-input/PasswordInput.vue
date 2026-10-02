<script setup lang="ts">
import { EyeIcon, EyeOffIcon } from "@lucide/vue";
import { useVModel } from "@vueuse/core";
import { ref, type HTMLAttributes } from "vue";
import { useI18n } from "vue-i18n";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const props = defineProps<{
  defaultValue?: string;
  modelValue?: string;
  class?: HTMLAttributes["class"];
  id?: string;
  autocomplete?: string;
  disabled?: boolean;
  "aria-invalid"?: boolean | "true" | "false";
}>();

const emits = defineEmits<{
  "update:modelValue": [payload: string];
}>();

const { t } = useI18n();

const modelValue = useVModel(props, "modelValue", emits, {
  passive: true,
  defaultValue: props.defaultValue ?? "",
});

const visible = ref(false);
</script>

<template>
  <div :class="cn('relative', props.class)">
    <Input
      :id="id"
      v-model="modelValue"
      :type="visible ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :disabled="disabled"
      :aria-invalid="props['aria-invalid']"
      class="pr-9"
    />
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      class="text-muted-foreground absolute top-1/2 right-1 -translate-y-1/2"
      :aria-label="visible ? t('common.hidePassword') : t('common.showPassword')"
      :disabled="disabled"
      @click="visible = !visible"
    >
      <EyeOffIcon v-if="visible" />
      <EyeIcon v-else />
    </Button>
  </div>
</template>
