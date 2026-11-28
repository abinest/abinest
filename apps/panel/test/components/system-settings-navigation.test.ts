import { type PublicUser, type UserRole } from "@abinest/contracts";
import { flushPromises, mount } from "@vue/test-utils";
import { NMessageProvider } from "naive-ui";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";

import { globalConfig } from "./helpers";

import UserMenu from "@/components/layout/UserMenu.vue";
import { router } from "@/router";
import { useAuthStore } from "@/stores/auth.store";

// The guard is under test, not the screens it lets through.
const stub = vi.hoisted(() => ({ default: { render: () => null } }));
vi.mock("@/layouts/AppLayout.vue", () => stub);
vi.mock("@/views/DashboardView.vue", () => stub);
vi.mock("@/views/settings/SystemSettingsView.vue", () => stub);

function signIn(role: UserRole): void {
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuthStore();
  // Test double: the guard and the menu read only these fields.
  auth.setUser({ id: "u1", email: "ada@example.com", name: "Ada", role } as PublicUser);
  auth.sessionReady = true;
}

async function adminLinks(): Promise<(string | null)[]> {
  const global = globalConfig();
  const wrapper = mount(
    { render: () => h(NMessageProvider, null, { default: () => h(UserMenu) }) },
    { global: { plugins: [...global.plugins, router] }, attachTo: document.body },
  );
  await wrapper.find("button[aria-haspopup='dialog']").trigger("click");
  await flushPromises();
  // The panel is teleported to the body, outside the wrapper.
  const links = document.body.querySelectorAll(".user-menu-section--admin a");
  const hrefs = [...links].map((link) => link.getAttribute("href"));
  wrapper.unmount();
  return hrefs;
}

describe("system settings navigation", () => {
  beforeEach(async () => {
    signIn("ADMIN");
    await router.push("/");
    await flushPromises();
  });

  it("lists Settings with Users and Plugins for an admin, who can open it", async () => {
    expect(await adminLinks()).toEqual(["/users", "/plugins", "/settings"]);

    await router.push("/settings?tab=email");

    expect(router.currentRoute.value.name).toBe("settings");
    expect(router.currentRoute.value.query.tab).toBe("email");
  });

  it("hides the entry from a USER and redirects them to the dashboard", async () => {
    signIn("USER");

    expect(await adminLinks()).toEqual([]);
    await router.push("/settings");

    expect(router.currentRoute.value.name).toBe("dashboard");
  });
});
