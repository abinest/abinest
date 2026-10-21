import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "abitrack.theme";

function resolveInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** UI theme (light/dark), persisted locally. App.vue feeds it to NConfigProvider. */
export const useThemeStore = defineStore("theme", () => {
  const mode = ref<ThemeMode>(resolveInitialTheme());
  const isDark = computed(() => mode.value === "dark");

  function set(next: ThemeMode): void {
    mode.value = next;
  }

  function toggle(): void {
    mode.value = isDark.value ? "light" : "dark";
  }

  watch(
    mode,
    (next) => {
      localStorage.setItem(THEME_STORAGE_KEY, next);
      document.documentElement.dataset.theme = next;
    },
    { immediate: true },
  );

  return { mode, isDark, set, toggle };
});
