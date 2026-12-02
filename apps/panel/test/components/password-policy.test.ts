import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import PasswordRules from "@/components/auth/PasswordRules.vue";
import PasswordExpiryNotice from "@/components/layout/PasswordExpiryNotice.vue";
import { usePasswordExpiryRedirect } from "@/composables/usePasswordExpiryRedirect";
import { i18n } from "@/plugins/i18n";
import { passwordExpiryRedirect } from "@/router/password-expiry-guard";
import { useAuthStore } from "@/stores/auth.store";
import PasswordExpiredView from "@/views/auth/PasswordExpiredView.vue";
import RegisterView from "@/views/auth/RegisterView.vue";

const api = vi.hoisted(() => ({
  read: vi.fn(),
  ensureCsrf: vi.fn(),
  register: vi.fn(),
  changePassword: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: { read: api.read } }));
vi.mock("@/api/auth.api", () => ({
  authApi: {
    ensureCsrf: api.ensureCsrf,
    register: api.register,
    changePassword: api.changePassword,
    me: api.me,
    logout: api.logout,
  },
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const NO_RULES = {
  minLength: 8,
  requireUppercase: false,
  requireLowercase: false,
  requireDigit: false,
  requireSymbol: false,
};
const DAY_MS = 86_400_000;

function givenPolicy(overrides: Partial<typeof NO_RULES> = {}): void {
  api.read.mockResolvedValue({
    appName: "abinest",
    callsEnabled: false,
    uploadLimits: { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null },
    access: { registration: "open", projectCreation: "everyone", maxJoinLinkDuration: "unlimited" },
    passwordPolicy: { ...NO_RULES, ...overrides },
  });
}

function violation(rules: string[]): AxiosError {
  const error = new AxiosError("rejected");
  // Test double: the panel reads only the status and the problem body.
  error.response = {
    status: 422,
    data: {
      type: "about:blank",
      title: "Rejected",
      status: 422,
      code: "PASSWORD_POLICY_VIOLATION",
      traceId: "t1",
      errors: rules.map((message) => ({ path: "newPassword", message })),
    },
  } as AxiosResponse;
  return error;
}

let wrapper: VueWrapper | undefined;
let router: Router;

async function render(component: Component, path = "/", props: object = {}): Promise<VueWrapper> {
  const blank = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: blank },
      { path: "/login", name: "login", component: blank },
      { path: "/profile", name: "profile", component: blank },
      { path: "/register", name: "register", component: blank },
      { path: "/password-expired", name: "password-expired", component: blank },
      { path: "/rooms/:roomId", name: "rooms", component: blank },
    ],
  });
  await router.push(path);
  const pinia = createPinia();
  setActivePinia(pinia);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(component, {
    props,
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
  return wrapper;
}

function signedIn(passwordExpiresAt: string | null): void {
  // Test double: the screens read only these fields.
  useAuthStore().setUser({ id: "u1", email: "a@b.com", role: "USER", passwordExpiresAt } as never);
}

beforeEach(() => {
  vi.resetAllMocks();
  i18n.global.locale.value = "en";
  givenPolicy();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("password rules checklist", () => {
  const rulesFor = (password: string, rules: typeof NO_RULES) =>
    render(PasswordRules, "/", { id: "rules", password, rules });

  it("lists only the length rule by default", async () => {
    await rulesFor("", NO_RULES);

    expect(wrapper!.findAll("li").map((item) => item.text())).toEqual([
      "At least 8 characters not met",
    ]);
  });

  it("lists every enabled class and marks the ones the password meets", async () => {
    const rules = { ...NO_RULES, minLength: 12, requireDigit: true, requireSymbol: true };
    await rulesFor("password-1", rules);

    expect(wrapper!.findAll("li").map((item) => item.text())).toEqual([
      "At least 12 characters not met",
      "A number met",
      "A symbol, such as ! or ? met",
    ]);
  });

  it("updates as the password changes", async () => {
    const rules = { ...NO_RULES, requireUppercase: true };
    await rulesFor("password", rules);
    expect(wrapper!.text()).toContain("An uppercase letter not met");

    await wrapper!.setProps({ password: "Password" });

    expect(wrapper!.text()).toContain("An uppercase letter met");
  });

  it("says a recently used password was refused", async () => {
    await render(PasswordRules, "/", {
      id: "rules",
      password: "x",
      rules: NO_RULES,
      historyRejected: true,
    });

    expect(wrapper!.get("[role='alert']").text()).toBe(
      "You used this password recently. Choose a different one.",
    );
  });
});

describe("registration form rules", () => {
  async function fill(password: string): Promise<void> {
    const inputs = wrapper!.findAll("input");
    await inputs[0]!.setValue("ali@gmail.com");
    await inputs[1]!.setValue(password);
    await wrapper!.get("form").trigger("submit");
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
  }

  it("lists the published rules and blocks a password that breaks them", async () => {
    givenPolicy({ requireDigit: true });
    await render(RegisterView);

    expect(wrapper!.text()).toContain("A number");
    await fill("password-only");

    expect(api.register).not.toHaveBeenCalled();
  });

  it("sends a password that meets the rules", async () => {
    givenPolicy({ requireDigit: true });
    api.register.mockResolvedValue({ user: { id: "u1", email: "ali@gmail.com", role: "USER" } });
    await render(RegisterView);

    await fill("password-1");

    expect(api.register).toHaveBeenCalledTimes(1);
  });
});

describe("forced password change", () => {
  async function submit(): Promise<void> {
    const inputs = wrapper!.findAll("input");
    await inputs[0]!.setValue("old-password-1");
    await inputs[1]!.setValue("new-password-1");
    await inputs[2]!.setValue("new-password-1");
    await wrapper!.get("form").trigger("submit");
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushPromises();
  }

  it("changes the password and returns to the requested page", async () => {
    api.changePassword.mockResolvedValue(undefined);
    api.me.mockResolvedValue({
      id: "u1",
      email: "a@b.com",
      role: "USER",
      passwordExpiresAt: new Date(Date.now() + 90 * DAY_MS).toISOString(),
    });
    await render(PasswordExpiredView, "/password-expired?redirect=%2Frooms%2Fr1");

    await submit();

    expect(api.changePassword).toHaveBeenCalledWith({
      currentPassword: "old-password-1",
      newPassword: "new-password-1",
    });
    expect(router.currentRoute.value.fullPath).toBe("/rooms/r1");
    expect(useAuthStore().passwordExpired).toBe(false);
  });

  it("keeps the input and names a refused history match", async () => {
    api.changePassword.mockRejectedValue(violation(["history"]));
    await render(PasswordExpiredView, "/password-expired");

    await submit();

    expect(wrapper!.text()).toContain("You used this password recently.");
    expect(router.currentRoute.value.path).toBe("/password-expired");
    expect((wrapper!.findAll("input")[1]!.element as HTMLInputElement).value).toBe(
      "new-password-1",
    );
  });

  it("offers sign out", async () => {
    api.logout.mockResolvedValue(undefined);
    await render(PasswordExpiredView, "/password-expired");

    const signOut = wrapper!.findAll("button").find((item) => item.text() === "Sign out");
    await signOut!.trigger("click");
    await flushPromises();

    expect(api.logout).toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("login");
  });
});

describe("route guard for an expired password", () => {
  it("sends every other route to the forced screen and keeps the target", () => {
    expect(passwordExpiryRedirect(true, { name: "rooms", fullPath: "/rooms/r1" })).toEqual({
      name: "password-expired",
      query: { redirect: "/rooms/r1" },
    });
  });

  it("lets the forced screen load while the password is expired", () => {
    expect(
      passwordExpiryRedirect(true, { name: "password-expired", fullPath: "/password-expired" }),
    ).toBeNull();
  });

  it("sends the forced screen to the dashboard once the password is fine", () => {
    expect(
      passwordExpiryRedirect(false, { name: "password-expired", fullPath: "/password-expired" }),
    ).toEqual({ name: "dashboard" });
  });

  it("leaves other routes alone while the password is fine", () => {
    expect(passwordExpiryRedirect(false, { name: "rooms", fullPath: "/rooms/r1" })).toBeNull();
  });
});

describe("expired password state", () => {
  const Probe = defineComponent(() => {
    usePasswordExpiryRedirect();
    return () => h("div");
  });

  it("is expired once the stored date has passed", async () => {
    await render(Probe);

    signedIn(new Date(Date.now() - 1000).toISOString());

    expect(useAuthStore().passwordExpired).toBe(true);
  });

  it("is not expired with a future date or no expiry", async () => {
    await render(Probe);

    signedIn(new Date(Date.now() + DAY_MS).toISOString());
    expect(useAuthStore().passwordExpired).toBe(false);

    signedIn(null);
    expect(useAuthStore().passwordExpired).toBe(false);
  });

  it("sends the user to the forced screen when the API reports expiry", async () => {
    await render(Probe, "/rooms/r1");
    signedIn(new Date(Date.now() + DAY_MS).toISOString());

    useAuthStore().markPasswordExpired();
    await flushPromises();

    expect(router.currentRoute.value.name).toBe("password-expired");
    expect(router.currentRoute.value.query.redirect).toBe("/rooms/r1");
  });

  it("forgets the API report once a fresh user is stored", async () => {
    await render(Probe);
    signedIn(new Date(Date.now() + DAY_MS).toISOString());
    useAuthStore().markPasswordExpired();

    signedIn(new Date(Date.now() + 90 * DAY_MS).toISOString());

    expect(useAuthStore().passwordExpired).toBe(false);
  });
});

describe("expiry warning", () => {
  async function noticeFor(expiresInMs: number | null): Promise<string> {
    await render(PasswordExpiryNotice);
    signedIn(expiresInMs === null ? null : new Date(Date.now() + expiresInMs).toISOString());
    await flushPromises();
    return wrapper!.text();
  }

  it("warns in days during the last week", async () => {
    expect(await noticeFor(3 * DAY_MS - 1000)).toContain("Your password expires in 3 days.");
  });

  it("counts hours in the last day", async () => {
    expect(await noticeFor(5 * 3_600_000 - 1000)).toContain("Your password expires in 5 hours.");
  });

  it("uses the singular for the last hour", async () => {
    expect(await noticeFor(30 * 60_000)).toContain("Your password expires in 1 hour.");
  });

  it("stays quiet more than a week ahead, with no expiry or once expired", async () => {
    expect(await noticeFor(8 * DAY_MS)).toBe("");
    wrapper?.unmount();
    expect(await noticeFor(null)).toBe("");
    wrapper?.unmount();
    expect(await noticeFor(-1000)).toBe("");
  });

  it("links to the profile", async () => {
    await noticeFor(2 * DAY_MS);

    expect(wrapper!.get("a").attributes("href")).toBe("/profile");
  });

  it("is translated to Turkish", async () => {
    i18n.global.locale.value = "tr";

    expect(await noticeFor(3 * DAY_MS - 1000)).toContain("Parolanın süresi 3 gün sonra doluyor.");
  });
});
