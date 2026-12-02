<script setup lang="ts">
import { LoaderCircleIcon, MoonIcon, SunIcon } from "@lucide/vue";
import { useI18n } from "vue-i18n";

import { type ThemeMode } from "@/stores/theme.store";

defineProps<{ mode: ThemeMode; pending: ThemeMode | null }>();

const emit = defineEmits<{ select: [mode: ThemeMode] }>();

const CHOICES = [
  { mode: "light", icon: SunIcon, labelKey: "theme.light" },
  { mode: "dark", icon: MoonIcon, labelKey: "theme.dark" },
] as const;

const { t } = useI18n();
</script>

<template>
  <div class="user-menu-theme" role="group" :aria-label="t('preferences.theme')">
    <button
      v-for="choice in CHOICES"
      :key="choice.mode"
      type="button"
      class="user-menu-theme-choice"
      :aria-label="t(choice.labelKey)"
      :title="t(choice.labelKey)"
      :aria-pressed="choice.mode === mode"
      :aria-busy="choice.mode === pending || undefined"
      :aria-disabled="pending !== null || undefined"
      @click="emit('select', choice.mode)"
    >
      <LoaderCircleIcon
        v-if="choice.mode === pending"
        class="user-menu-spinner"
        :size="14"
        aria-hidden="true"
      />
      <component :is="choice.icon" v-else :size="14" aria-hidden="true" />
    </button>
  </div>
</template>

<style scoped>
.user-menu-theme {
  display: flex;
  flex-shrink: 0;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--hover-color);
}

.user-menu-theme-choice {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: var(--menu-segment-height);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-color-3);
  cursor: pointer;
  transition:
    background-color 120ms ease-out,
    color 120ms ease-out;
}

.user-menu-theme-choice:hover {
  color: var(--text-color-2);
}

.user-menu-theme-choice[aria-pressed="true"] {
  background: var(--popover-color);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.16);
  color: var(--text-color-2);
}

.user-menu-theme-choice[aria-disabled="true"] {
  cursor: wait;
}

.user-menu-theme-choice:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

@media (prefers-reduced-motion: reduce) {
  .user-menu-theme-choice {
    transition: none;
  }
}

/* Dark popovers are lighter than the track, so the raised segment needs ink instead of surface. */
[data-theme="dark"] .user-menu-panel .user-menu-theme-choice[aria-pressed="true"] {
  background: color-mix(in srgb, var(--text-color-2) 22%, transparent);
}
</style>
