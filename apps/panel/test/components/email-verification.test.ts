import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { i18n } from "@/plugins/i18n";
import { emailVerificationRedirect } from "@/router/email-verification-guard";
import { useAuthStore } from "@/stores/auth.store";
import EmailVerificationView from "@/views/auth/EmailVerificationView.vue";

const api = vi.hoisted(() => ({
  confirmEmail: vi.fn(),
  resendEmail: vi.fn(),
  me: vi.fn(),
  logout: vi.fn(),
  ensureCsrf: vi.fn(),
  register: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@/api/verification.api", () => ({
  verificationApi: { confirmEmail: api.confirmEmail, resendEmail: api.resendEmail },
}));
vi.mock("@/api/auth.api", () => ({
  authApi: {
    me: api.me,
    logout: api.logout,
    ensureCsrf: api.ensureCsrf,
    register: api.register,
  },
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

function problem(code: string, status: number): AxiosError {
  const error = new AxiosError("rejected");
  // Test double: the panel reads only the status and the problem body.
  error.response = {
    status,
    data: { type: "about:blank", title: "Rejected", status, code, traceId: "t1" },
  } as AxiosResponse;
  return error;
}

const pendingUser = {
  id: "u1",
  email: "ali@acme.com",
  role: "USER",
  emailVerified: false,
  emailVerificationPending: true,
};
const verifiedUser = { ...pendingUser, emailVerified: true, emailVerificationPending: false };

let wrapper: VueWrapper | undefined;
let router: Router;
let auth: ReturnType<typeof useAuthStore>;

async function render(options: { path?: string; codeSentOnRegistration?: boolean } = {}) {
  const blank = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: blank },
      { path: "/login", name: "login", component: blank },
      { path: "/join/:token", name: "project-join", component: blank },
      { path: "/verify-email", name: "verify-email", component: EmailVerificationView },
    ],
  });
  await router.push(options.path ?? "/verify-email");
  const pinia = createPinia();
  setActivePinia(pinia);
  auth = useAuthStore();
  // Test double: the screen reads only these fields.
  auth.setUser(pendingUser as never);
  if (options.codeSentOnRegistration) {
    api.register.mockResolvedValue({ user: pendingUser });
    await auth.register({ email: "ali@acme.com", password: "password-1" });
  }
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(EmailVerificationView, {
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await settle();
}

async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

async function typeDigits(code: string): Promise<void> {
  const boxes = wrapper!.findAll("input");
  for (const [index, digit] of [...code].entries()) {
    await boxes[index]!.setValue(digit);
  }
  await settle();
}

/** The sixth digit submits by itself; a shorter code needs the button. */
async function enterCode(code: string): Promise<void> {
  await typeDigits(code);
  if (code.length < 6) {
    await wrapper!.get("form").trigger("submit");
    await settle();
  }
}

const buttonLabelled = (label: string) =>
  wrapper!.findAll("button").find((button) => button.text() === label);

beforeEach(() => {
  vi.resetAllMocks();
  i18n.global.locale.value = "en";
  api.resendEmail.mockResolvedValue(undefined);
  api.confirmEmail.mockResolvedValue(verifiedUser);
  api.logout.mockResolvedValue(undefined);
  api.me.mockResolvedValue(verifiedUser);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("emailVerificationRedirect", () => {
  it("sends a pending user to the verification screen and keeps the target", () => {
    expect(emailVerificationRedirect(true, { name: "rooms", fullPath: "/rooms/r1" })).toEqual({
      name: "verify-email",
      query: { redirect: "/rooms/r1" },
    });
  });

  it("keeps a pending user on the verification screen", () => {
    expect(
      emailVerificationRedirect(true, { name: "verify-email", fullPath: "/verify-email" }),
    ).toBe(null);
  });

  it("sends a user who is not pending away from the verification screen", () => {
    expect(
      emailVerificationRedirect(false, { name: "verify-email", fullPath: "/verify-email" }),
    ).toEqual({ name: "dashboard" });
    expect(emailVerificationRedirect(false, { name: "rooms", fullPath: "/rooms/r1" })).toBe(null);
  });
});

describe("auth store verification state", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    auth = useAuthStore();
  });

  it("is pending when the user says so", () => {
    auth.setUser(pendingUser as never);

    expect(auth.emailVerificationPending).toBe(true);
  });

  it("becomes pending when the API reports it, and clears when the user is read again", () => {
    auth.setUser(verifiedUser as never);
    auth.markEmailVerificationPending();
    expect(auth.emailVerificationPending).toBe(true);

    auth.setUser(verifiedUser as never);

    expect(auth.emailVerificationPending).toBe(false);
  });

  it("remembers a code sent by registration once", async () => {
    api.ensureCsrf.mockResolvedValue(undefined);
    api.register.mockResolvedValue({ user: pendingUser });
    await auth.register({ email: "ali@acme.com", password: "password-1" });

    expect(auth.takeCodeSentOnRegistration()).toBe(true);
    expect(auth.takeCodeSentOnRegistration()).toBe(false);
  });

  it("does not remember a code when registration leaves the user verified", async () => {
    api.ensureCsrf.mockResolvedValue(undefined);
    api.register.mockResolvedValue({ user: verifiedUser });
    await auth.register({ email: "ali@acme.com", password: "password-1" });

    expect(auth.takeCodeSentOnRegistration()).toBe(false);
  });
});

describe("verification screen", () => {
  it("shows one box per digit, with a numeric keypad on a phone", async () => {
    await render();

    const boxes = wrapper!.findAll("input");
    expect(boxes).toHaveLength(6);
    expect(boxes.every((box) => box.attributes("inputmode") === "numeric")).toBe(true);
    expect(boxes[0]!.attributes("autocomplete")).toBe("one-time-code");
    expect(boxes[2]!.attributes("aria-label")).toBe("Digit 3");
  });

  it("ignores anything but digits", async () => {
    await render();
    const boxes = wrapper!.findAll("input");

    await boxes[0]!.setValue("a");
    await settle();

    expect(boxes[0]!.element.value).toBe("");
  });

  it("submits by itself when the sixth digit is entered", async () => {
    await render();

    await typeDigits("123456");

    expect(api.confirmEmail).toHaveBeenCalledTimes(1);
    expect(api.confirmEmail).toHaveBeenCalledWith({ code: "123456" });
  });

  it("does not submit before the sixth digit", async () => {
    await render();

    await typeDigits("12345");

    expect(api.confirmEmail).not.toHaveBeenCalled();
  });

  it("takes a pasted code", async () => {
    await render();

    await wrapper!.findAll("input")[0]!.trigger("paste", {
      clipboardData: { getData: () => "654321" },
    });
    await settle();

    expect(api.confirmEmail).toHaveBeenCalledWith({ code: "654321" });
  });

  it("asks for a code when it opens", async () => {
    await render();

    expect(api.resendEmail).toHaveBeenCalledTimes(1);
    expect(wrapper!.text()).toContain("ali@acme.com");
  });

  it("does not ask for a second code right after registration", async () => {
    await render({ codeSentOnRegistration: true });

    expect(api.resendEmail).not.toHaveBeenCalled();
  });

  it("shows no error when a code was sent less than a minute ago", async () => {
    api.resendEmail.mockRejectedValue(problem("RATE_LIMITED", 429));
    await render();

    expect(wrapper!.find("[role='alert']").exists()).toBe(false);
  });

  it("shows the translated message when the code cannot be sent", async () => {
    api.resendEmail.mockRejectedValue(problem("MAIL_SEND_FAILED", 502));
    await render();

    expect(wrapper!.get("[role='alert']").text()).not.toBe("");
    expect(wrapper!.get("[role='alert']").text()).not.toContain("rejected");
  });

  it("sends a new code on request and says so", async () => {
    await render();
    api.resendEmail.mockClear();

    await buttonLabelled("Send a new code")!.trigger("click");
    await settle();

    expect(api.resendEmail).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("A new code is on its way.");
  });

  it("confirms the code and returns to the page the user asked for", async () => {
    await render({ path: "/verify-email?redirect=/join/abc" });

    await enterCode("123456");

    expect(api.confirmEmail).toHaveBeenCalledWith({ code: "123456" });
    expect(auth.emailVerificationPending).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe("/join/abc");
  });

  it("falls back to the dashboard without a target", async () => {
    await render();

    await enterCode("123456");

    expect(router.currentRoute.value.name).toBe("dashboard");
  });

  it("shows the translated message for a wrong code and keeps the form", async () => {
    await render();
    api.confirmEmail.mockRejectedValue(problem("EMAIL_CODE_INVALID", 422));

    await enterCode("123456");

    expect(wrapper!.get("[role='alert']").text()).toBe("That code is wrong or has expired.");
    expect(wrapper!.find("form").exists()).toBe(true);
    expect(auth.emailVerificationPending).toBe(true);
  });

  it("shows the translated message and keeps the code when attempts are capped", async () => {
    await render();
    api.confirmEmail.mockRejectedValue(problem("RATE_LIMITED", 429));

    await enterCode("123456");

    expect(wrapper!.get("[role='alert']").text()).toBe("Too many requests. Please slow down.");
    expect(wrapper!.findAll("input").map((box) => box.element.value)).toEqual([..."123456"]);
    expect(auth.emailVerificationPending).toBe(true);
  });

  it("does not send a malformed code", async () => {
    await render();

    await enterCode("12");

    expect(api.confirmEmail).not.toHaveBeenCalled();
    expect(wrapper!.text()).toContain("Enter the 6-digit code.");
  });

  it("leaves when verification turned out not to be required", async () => {
    await render({ path: "/verify-email?redirect=/join/abc" });
    api.confirmEmail.mockRejectedValue(problem("EMAIL_VERIFICATION_NOT_REQUIRED", 409));

    await enterCode("123456");

    expect(api.me).toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/join/abc");
  });

  it("signs the user out", async () => {
    await render();

    await buttonLabelled("Sign out")!.trigger("click");
    await settle();

    expect(api.logout).toHaveBeenCalled();
    expect(auth.isAuthenticated).toBe(false);
    expect(router.currentRoute.value.name).toBe("login");
  });

  it("is written in Turkish for a Turkish user", async () => {
    i18n.global.locale.value = "tr";
    await render();

    expect(wrapper!.text()).toContain("E-postanı doğrula");
    expect(buttonLabelled("Yeni kod gönder")).toBeDefined();
  });
});
