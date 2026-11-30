import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component } from "vue";

import App from "@/App.vue";
import AppDirectory from "@/components/layout/AppDirectory.vue";
import AppName from "@/components/layout/AppName.vue";
import { APP_NAME_STORAGE_KEY } from "@/composables/usePublicSettings";
import AuthLayout from "@/layouts/AuthLayout.vue";
import JoinLayout from "@/layouts/JoinLayout.vue";
import { i18n } from "@/plugins/i18n";
import "@/plugins/query";

const api = vi.hoisted(() => ({ read: vi.fn() }));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: api }));
vi.mock("@tanstack/vue-query-devtools", () => ({
  VueQueryDevtools: { render: () => null },
}));

const stubs = {
  RouterView: true,
  LocaleSwitcher: true,
  ThemeToggle: true,
  DirectoryAction: true,
  DirectoryCallBanner: true,
  DirectoryFooter: true,
  DirectorySearch: true,
  DirectoryTree: true,
  MentionInbox: true,
};

let wrapper: VueWrapper | undefined;

async function render(component: Component): Promise<VueWrapper> {
  const pinia = createPinia();
  setActivePinia(pinia);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(component, {
    global: { plugins: [i18n, pinia, [VueQueryPlugin, { queryClient }]] as never, stubs },
  });
  await flushPromises();
  return wrapper;
}

const shownName = () => wrapper!.get(".app-name").text();

describe("application name", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    i18n.global.locale.value = "en";
    document.title = "abinest";
    api.read.mockResolvedValue({ appName: "Acme Chat", callsEnabled: true });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllGlobals();
  });

  it.each([
    ["sign-in and registration pages", AuthLayout],
    ["join page", JoinLayout],
    ["directory masthead", AppDirectory],
  ])("shows the configured name on the %s in every locale", async (_label, component) => {
    for (const locale of ["en", "tr"] as const) {
      i18n.global.locale.value = locale;

      await render(component);

      expect(shownName()).toBe("Acme Chat");
      expect(wrapper!.get(".app-name").attributes("title")).toBe("Acme Chat");
      wrapper!.unmount();
    }
    wrapper = undefined;
  });

  it("titles the browser tab with the name only", async () => {
    await render(App);

    expect(document.title).toBe("Acme Chat");
  });

  it("reads the name again when the window regains focus", async () => {
    await render(App);
    api.read.mockResolvedValue({ appName: "Renamed Elsewhere", callsEnabled: true });

    window.dispatchEvent(new Event("focus"));

    await vi.waitFor(() => expect(document.title).toBe("Renamed Elsewhere"));
  });

  it("shows the last known name while the read is pending", async () => {
    localStorage.setItem(APP_NAME_STORAGE_KEY, "Stored Name");
    api.read.mockReturnValue(new Promise(() => undefined));

    await render(AppName);

    expect(shownName()).toBe("Stored Name");
  });

  it("keeps the last known name when the read fails", async () => {
    localStorage.setItem(APP_NAME_STORAGE_KEY, "Stored Name");
    api.read.mockRejectedValue(new Error("offline"));

    await render(AppName);

    expect(shownName()).toBe("Stored Name");
  });

  it("falls back to abinest when nothing is stored and the read fails", async () => {
    api.read.mockRejectedValue(new Error("offline"));

    await render(AppName);

    expect(shownName()).toBe("abinest");
  });

  it("stores the name it receives", async () => {
    await render(AppName);

    expect(localStorage.getItem(APP_NAME_STORAGE_KEY)).toBe("Acme Chat");
  });

  it("shows the received name when browser storage throws", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });

    await render(AppName);

    expect(shownName()).toBe("Acme Chat");
  });
});
