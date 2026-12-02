import { darkTheme, lightTheme } from "naive-ui";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { toCssVariableName, useThemeStore } from "@/stores/theme.store";

const VARIABLES = {
  "--primary-color": "primaryColor",
  "--divider-color": "dividerColor",
  "--text-color-1": "textColor1",
  "--card-color": "cardColor",
  "--base-color": "baseColor",
} as const;

function readRootVariables(): Record<string, string> {
  const computed = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    Object.keys(VARIABLES).map((name) => [name, computed.getPropertyValue(name)]),
  );
}

function naiveValues(common: typeof lightTheme.common): Record<string, string> {
  return Object.fromEntries(
    Object.entries(VARIABLES).map(([name, token]) => [name, common[token]]),
  );
}

describe("theme store", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("style");
    document.getElementById("theme-tokens")?.remove();
    setActivePinia(createPinia());
  });

  it("declares the initial mode as the document color scheme", () => {
    localStorage.setItem("abinest.theme", "dark");

    useThemeStore();

    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("updates the color scheme when the theme is toggled", async () => {
    localStorage.setItem("abinest.theme", "light");
    const theme = useThemeStore();
    expect(document.documentElement.style.colorScheme).toBe("light");

    theme.toggle();
    await nextTick();

    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it.each([
    ["light", lightTheme.common],
    ["dark", darkTheme.common],
  ])("puts the %s theme tokens on the document root", (mode, common) => {
    localStorage.setItem("abinest.theme", mode);

    useThemeStore();

    expect(readRootVariables()).toEqual(naiveValues(common));
  });

  it("replaces the theme variables when the theme is toggled", async () => {
    localStorage.setItem("abinest.theme", "light");
    const theme = useThemeStore();

    theme.toggle();
    await nextTick();

    expect(readRootVariables()).toEqual(naiveValues(darkTheme.common));
    expect(document.querySelectorAll("#theme-tokens")).toHaveLength(1);
  });

  it("keeps the theme variables out of the root element's style attribute", () => {
    useThemeStore();

    expect(document.documentElement.getAttribute("style")).not.toContain("--");
  });

  it.each([
    ["textColor1", "--text-color-1"],
    ["buttonColor2Hover", "--button-color-2-hover"],
    ["primaryColorSuppl", "--primary-color-suppl"],
    ["boxShadow2", "--box-shadow-2"],
  ])("names %s as %s", (token, variable) => {
    expect(toCssVariableName(token)).toBe(variable);
  });
});
