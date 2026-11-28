import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";

import { useThemeStore } from "@/stores/theme.store";

describe("theme store", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("style");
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
});
