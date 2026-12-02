import { darkTheme, lightTheme, type ThemeCommonVars } from "naive-ui";
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";

export type ThemeMode = "light" | "dark";

const THEME_STORAGE_KEY = "abinest.theme";
const TOKEN_STYLE_ID = "theme-tokens";

// An override added here must also reach NConfigProvider, or Naive and the CSS variables disagree.
const THEME_TOKEN_OVERRIDES: Readonly<Partial<ThemeCommonVars>> = Object.freeze({});

export function themeTokens(mode: ThemeMode): ThemeCommonVars {
  return { ...(mode === "dark" ? darkTheme : lightTheme).common, ...THEME_TOKEN_OVERRIDES };
}

// Must match the names Naive's NElement gives the same tokens.
export function toCssVariableName(key: string): string {
  const words = key.replace(/(?<=[a-z])(?=[A-Z])|(?<=[a-zA-Z])(?=\d)|(?<=\d)(?=[a-zA-Z])/g, "-");
  return `--${words.toLowerCase()}`;
}

function resolveInitialTheme(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function tokenStyleElement(): HTMLElement {
  const existing = document.getElementById(TOKEN_STYLE_ID);
  if (existing) {
    return existing;
  }
  const style = document.createElement("style");
  style.id = TOKEN_STYLE_ID;
  document.head.append(style);
  return style;
}

function applyThemeCssVars(mode: ThemeMode, tokens: ThemeCommonVars): void {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  const declarations = Object.entries(tokens)
    .filter(([key]) => key !== "name")
    .map(([key, value]) => `${toCssVariableName(key)}: ${String(value)};`);
  tokenStyleElement().textContent = `:root {\n${declarations.join("\n")}\n}`;
}

/** UI theme (light/dark), persisted locally. App.vue feeds it to NConfigProvider. */
export const useThemeStore = defineStore("theme", () => {
  const mode = ref<ThemeMode>(resolveInitialTheme());
  const isDark = computed(() => mode.value === "dark");
  const tokens = computed(() => themeTokens(mode.value));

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
      applyThemeCssVars(next, tokens.value);
    },
    { immediate: true },
  );

  return { mode, isDark, tokens, set, toggle };
});
