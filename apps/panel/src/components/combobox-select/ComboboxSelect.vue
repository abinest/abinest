<script setup lang="ts" generic="T extends string | number | null">
import { CheckIcon, ChevronsUpDownIcon } from "@lucide/vue";
import { computed } from "vue";

import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxAnchor,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";

const props = defineProps<{
  id?: string;
  options: readonly { value: T; label: string }[];
  placeholder: string;
  emptyText: string;
}>();

const model = defineModel<T>({ required: true });

const selectedLabel = computed(
  () => props.options.find((option) => option.value === model.value)?.label ?? "",
);

function optionKey(value: T): string {
  return value === null ? "null" : String(value);
}

// The input filters options. The trigger button shows the selected label.
function searchDisplayValue(): string {
  return "";
}
</script>

<template>
  <Combobox v-model="model" class="w-full">
    <ComboboxAnchor as-child>
      <ComboboxTrigger as-child>
        <Button :id="id" type="button" variant="outline" class="w-full justify-between font-normal">
          {{ selectedLabel }}
          <ChevronsUpDownIcon class="opacity-50" />
        </Button>
      </ComboboxTrigger>
    </ComboboxAnchor>
    <ComboboxList align="start">
      <ComboboxInput :display-value="searchDisplayValue" :placeholder="placeholder" />
      <ComboboxEmpty>{{ emptyText }}</ComboboxEmpty>
      <ComboboxGroup>
        <ComboboxItem
          v-for="option in options"
          :key="optionKey(option.value)"
          :value="option.value"
          :text-value="option.label"
        >
          {{ option.label }}
          <ComboboxItemIndicator>
            <CheckIcon />
          </ComboboxItemIndicator>
        </ComboboxItem>
      </ComboboxGroup>
    </ComboboxList>
  </Combobox>
</template>
