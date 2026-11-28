import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "abinest.theme";

/** Naive UI default common.primaryColor (light / darkTheme). */
const PRIMARY_BY_MODE: Record<ThemeMode, { bg: string; fg: string }> = {
  light: { bg: "#18a058", fg: "#ffffff" },
  dark: { bg: "#63e2b7", fg: "#004a34" },
};

function resolveInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeCssVars(mode: ThemeMode): void {
  const root = document.documentElement;
  const primary = PRIMARY_BY_MODE[mode];
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  root.style.setProperty("--primary-color", primary.bg);
  root.style.setProperty("--primary-color-text", primary.fg);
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
      applyThemeCssVars(next);
    },
    { immediate: true },
  );

  return { mode, isDark, set, toggle };
});
