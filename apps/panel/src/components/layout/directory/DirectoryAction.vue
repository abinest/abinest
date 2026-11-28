<script setup lang="ts">
import { LoaderCircleIcon } from "@lucide/vue";
import { type Component } from "vue";

withDefaults(
  defineProps<{
    label: string;
    icon: Component;
    loading?: boolean;
    disabled?: boolean;
  }>(),
  { loading: false, disabled: false },
);
</script>

<template>
  <button
    type="button"
    class="directory-action"
    :class="{ 'directory-action--busy': loading }"
    :aria-label="label"
    :aria-busy="loading || undefined"
    :title="label"
    :disabled="disabled || loading"
  >
    <LoaderCircleIcon v-if="loading" class="directory-spinner" :size="15" aria-hidden="true" />
    <component :is="icon" v-else :size="15" aria-hidden="true" />
  </button>
</template>
