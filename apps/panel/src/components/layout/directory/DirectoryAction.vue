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

<style>
.directory-action {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: var(--dir-action-size, 24px);
  height: var(--dir-action-size, 24px);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--dir-radius, 6px);
  background: transparent;
  color: var(--text-color-3);
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}

.directory-action:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.directory-action:hover,
.directory-action--open,
.directory-action[aria-pressed="true"] {
  background: var(--pressed-color);
  color: var(--text-color-2);
}

.directory-action:disabled {
  cursor: default;
  opacity: 0.5;
}

.directory-action--busy:disabled {
  cursor: wait;
  opacity: 1;
}

.directory-spinner {
  animation: directory-spin 800ms linear infinite;
}

@keyframes directory-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .directory-action {
    transition: none;
  }

  .directory-spinner {
    animation-duration: 2s;
  }
}
</style>
