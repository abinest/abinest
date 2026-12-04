import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

const STORAGE_KEY = "abinest.sidebarView";

async function load() {
  vi.resetModules();
  const module = await import("@/composables/useSidebarView");
  return module.useSidebarView();
}

describe("useSidebarView", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("opens Directory on a device with no stored view", async () => {
    const { view } = await load();

    expect(view.value).toBe("directory");
  });

  it("restores the stored view", async () => {
    localStorage.setItem(STORAGE_KEY, "mentions");

    const { view } = await load();

    expect(view.value).toBe("mentions");
  });

  it("falls back to Directory for a view the rail does not offer", async () => {
    localStorage.setItem(STORAGE_KEY, "settings");

    const { view } = await load();

    expect(view.value).toBe("directory");
  });

  it("stores the selected view for the next visit", async () => {
    const { view, select } = await load();

    select("notifications");
    await nextTick();

    expect(view.value).toBe("notifications");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("notifications");
    expect((await load()).view.value).toBe("notifications");
  });
});
