import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { i18n } from "@/plugins/i18n";
import ForgotPasswordView from "@/views/auth/ForgotPasswordView.vue";
import LoginView from "@/views/auth/LoginView.vue";
import ResetPasswordView from "@/views/auth/ResetPasswordView.vue";

const api = vi.hoisted(() => ({
  read: vi.fn(),
  ensureCsrf: vi.fn(),
  requestPasswordReset: vi.fn(),
  confirmPasswordReset: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: { read: api.read } }));
vi.mock("@/api/auth.api", () => ({
  authApi: {
    ensureCsrf: api.ensureCsrf,
    requestPasswordReset: api.requestPasswordReset,
    confirmPasswordReset: api.confirmPasswordReset,
  },
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const POLICY = {
  minLength: 8,
  requireUppercase: false,
  requireLowercase: false,
  requireDigit: false,
  requireSymbol: false,
};

function givenSettings(passwordResetEnabled: boolean, policy: Partial<typeof POLICY> = {}): void {
  api.read.mockResolvedValue({
    appName: "abinest",
    callsEnabled: false,
    uploadLimits: { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null },
    access: { registration: "open", projectCreation: "everyone", maxJoinLinkDuration: "unlimited" },
    passwordPolicy: { ...POLICY, ...policy },
    passwordResetEnabled,
  });
}

function problem(code: string, status: number, rules: string[] = []): AxiosError {
  const error = new AxiosError("rejected");
  // Test double: the panel reads only the status and the problem body.
  error.response = {
    status,
    data: {
      type: "about:blank",
      title: "Rejected",
      status,
      code,
      traceId: "t1",
      errors: rules.map((message) => ({ path: "newPassword", message })),
    },
  } as AxiosResponse;
  return error;
}

let wrapper: VueWrapper | undefined;
let router: Router;

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

async function render(component: Component, state: object = {}): Promise<VueWrapper> {
  const blank = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: blank },
      { path: "/auth/login", name: "login", component: blank },
      { path: "/auth/register", name: "register", component: blank },
      { path: "/auth/forgot-password", name: "forgot-password", component: blank },
      { path: "/auth/reset-password", name: "reset-password", component: blank },
    ],
  });
  await router.push("/");
  window.history.replaceState(state, "");
  const pinia = createPinia();
  setActivePinia(pinia);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(component, {
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await settle();
  return wrapper;
}

const fieldValues = () => wrapper!.findAll("input").map((input) => input.element.value);

async function submitReset(values: { email?: string; code?: string; password?: string }) {
  const inputs = wrapper!.findAll("input");
  if (values.email !== undefined) await inputs[0]!.setValue(values.email);
  if (values.code !== undefined) await inputs[1]!.setValue(values.code);
  await inputs[2]!.setValue(values.password ?? "new-password-9");
  await inputs[3]!.setValue(values.password ?? "new-password-9");
  await wrapper!.get("form").trigger("submit");
  await settle();
}

beforeEach(() => {
  vi.resetAllMocks();
  i18n.global.locale.value = "en";
  givenSettings(true);
  api.ensureCsrf.mockResolvedValue(undefined);
  api.requestPasswordReset.mockResolvedValue(undefined);
  api.confirmPasswordReset.mockResolvedValue(undefined);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("sign-in page", () => {
  it("offers Forgot password while mail is enabled", async () => {
    await render(LoginView);

    expect(wrapper!.text()).toContain("Forgot password?");
  });

  it("hides Forgot password while mail is disabled", async () => {
    givenSettings(false);
    await render(LoginView);

    expect(wrapper!.text()).not.toContain("Forgot password?");
  });
});

describe("forgot-password screen", () => {
  it("requests a code and opens the reset screen with the address filled in", async () => {
    await render(ForgotPasswordView);
    const push = vi.spyOn(router, "push");

    await wrapper!.get("input").setValue("ali@acme.com");
    await wrapper!.get("form").trigger("submit");
    await settle();

    expect(api.requestPasswordReset).toHaveBeenCalledWith({ email: "ali@acme.com" });
    expect(push).toHaveBeenCalledWith({
      name: "reset-password",
      state: { email: "ali@acme.com", requested: true },
    });
    expect(router.currentRoute.value.name).toBe("reset-password");
  });

  it("goes the same way for an address nobody owns", async () => {
    await render(ForgotPasswordView);

    await wrapper!.get("input").setValue("nobody@acme.com");
    await wrapper!.get("form").trigger("submit");
    await settle();

    expect(router.currentRoute.value.name).toBe("reset-password");
    expect(wrapper!.find("[role='alert']").exists()).toBe(false);
  });

  it("does not send a malformed address", async () => {
    await render(ForgotPasswordView);

    await wrapper!.get("input").setValue("ali");
    await wrapper!.get("form").trigger("submit");
    await settle();

    expect(api.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("explains that reset is unavailable and shows no form while mail is disabled", async () => {
    givenSettings(false);
    await render(ForgotPasswordView);

    expect(wrapper!.text()).toContain("Password reset is unavailable");
    expect(wrapper!.find("form").exists()).toBe(false);
  });

  it("shows the translated message when mail is switched off meanwhile", async () => {
    api.requestPasswordReset.mockRejectedValue(problem("MAIL_DISABLED", 422));
    await render(ForgotPasswordView);

    await wrapper!.get("input").setValue("ali@acme.com");
    await wrapper!.get("form").trigger("submit");
    await settle();

    expect(wrapper!.get("[role='alert']").text()).toBe("Email sending is turned off.");
    expect(router.currentRoute.value.name).toBe("dashboard");
  });
});

describe("reset-password screen", () => {
  it("fills the address from the forgot-password screen and says a code was sent", async () => {
    await render(ResetPasswordView, { email: "ali@acme.com", requested: true });

    expect(fieldValues()[0]).toBe("ali@acme.com");
    expect(wrapper!.text()).toContain("If an account exists for that address, we sent a code.");
  });

  it("lists the live password rules", async () => {
    givenSettings(true, { requireDigit: true });
    await render(ResetPasswordView);

    expect(wrapper!.text()).toContain("A number");
  });

  it("changes the password and opens the sign-in page", async () => {
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "123456" });

    expect(api.confirmPasswordReset).toHaveBeenCalledWith({
      email: "ali@acme.com",
      code: "123456",
      newPassword: "new-password-9",
    });
    expect(toast.success).toHaveBeenCalledWith("Password changed. Sign in with the new one.");
    expect(router.currentRoute.value.name).toBe("login");
  });

  it("keeps the address and the code but clears the password after a wrong code", async () => {
    api.confirmPasswordReset.mockRejectedValue(problem("EMAIL_CODE_INVALID", 422));
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "123456" });

    expect(wrapper!.get("[role='alert']").text()).toBe("That code is wrong or has expired.");
    expect(fieldValues()).toEqual(["ali@acme.com", "123456", "", ""]);
  });

  it("shows the translated message and keeps everything typed when attempts are capped", async () => {
    api.confirmPasswordReset.mockRejectedValue(problem("RATE_LIMITED", 429));
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "123456" });

    expect(wrapper!.get("[role='alert']").text()).toBe("Too many requests. Please slow down.");
    expect(fieldValues()).toEqual(["ali@acme.com", "123456", "new-password-9", "new-password-9"]);
  });

  it("marks a recently used password and keeps what was typed", async () => {
    api.confirmPasswordReset.mockRejectedValue(
      problem("PASSWORD_POLICY_VIOLATION", 422, ["history"]),
    );
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "123456" });

    expect(wrapper!.text()).toContain("You used this password recently. Choose a different one.");
    expect(fieldValues()[2]).toBe("new-password-9");
  });

  it("does not send a password that breaks the rules", async () => {
    givenSettings(true, { requireDigit: true });
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "123456", password: "password-only" });

    expect(api.confirmPasswordReset).not.toHaveBeenCalled();
  });

  it("does not send a malformed code", async () => {
    await render(ResetPasswordView);

    await submitReset({ email: "ali@acme.com", code: "12" });

    expect(api.confirmPasswordReset).not.toHaveBeenCalled();
    expect(wrapper!.text()).toContain("Enter the 6-digit code.");
  });

  it("explains that reset is unavailable and shows no form while mail is disabled", async () => {
    givenSettings(false);
    await render(ResetPasswordView);

    expect(wrapper!.text()).toContain("Password reset is unavailable");
    expect(wrapper!.find("form").exists()).toBe(false);
  });

  it("is written in Turkish for a Turkish visitor", async () => {
    i18n.global.locale.value = "tr";
    await render(ForgotPasswordView);

    expect(wrapper!.text()).toContain("Parolanı sıfırla");
    expect(wrapper!.text()).toContain("Kod gönder");
  });
});
