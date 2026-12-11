import { ErrorCode, type RegistrationMode, type SystemSettingGroup } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Component, computed, defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { usePublicSettings } from "@/composables/usePublicSettings";
import { useSettingsSave } from "@/composables/useSettingsSave";
import { i18n } from "@/plugins/i18n";
import LoginView from "@/views/auth/LoginView.vue";
import RegisterView from "@/views/auth/RegisterView.vue";
import ProjectJoinView from "@/views/projects/ProjectJoinView.vue";

const api = vi.hoisted(() => ({
  read: vi.fn(),
  ensureCsrf: vi.fn(),
  register: vi.fn(),
  login: vi.fn(),
  previewJoinToken: vi.fn(),
  patchSystemSettings: vi.fn(),
}));

vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: { read: api.read } }));
vi.mock("@/api/auth.api", () => ({
  authApi: { ensureCsrf: api.ensureCsrf, register: api.register, login: api.login },
}));
vi.mock("@/api/projects.api", () => ({
  projectsApi: { previewJoinToken: api.previewJoinToken },
}));
vi.mock("@/api/system.api", () => ({
  systemApi: { patchSystemSettings: api.patchSystemSettings },
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => ({ success: vi.fn(), error: vi.fn() }),
}));

const DEFAULT_ACCESS = {
  registration: "open",
  projectCreation: "everyone",
  maxJoinLinkDuration: "unlimited",
} as const;

function givenRegistration(registration: RegistrationMode): void {
  api.read.mockResolvedValue({
    appName: "abinest",
    callsEnabled: false,
    uploadLimits: { maxByteSize: 10_485_760, allowedExtensions: null, maxAttachments: null },
    access: { ...DEFAULT_ACCESS, registration },
  });
}

let wrapper: VueWrapper | undefined;
let router: Router;
let queryClient: QueryClient;

async function render(component: Component, path = "/"): Promise<VueWrapper> {
  const blank = { render: () => null };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: blank },
      { path: "/login", name: "login", component: blank },
      { path: "/register", name: "register", component: blank },
      { path: "/join/:token", name: "project-join", component: blank },
    ],
  });
  await router.push(path);
  const pinia = createPinia();
  setActivePinia(pinia);
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  wrapper = mount(component, {
    global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] as never },
  });
  await flushPromises();
  return wrapper;
}

const signUpLinks = () => wrapper!.findAll('a[href^="/register"]');
const signUpButtons = () => wrapper!.findAll("button").filter((item) => item.text() === "Sign up");

async function fillAndSubmit(): Promise<void> {
  const inputs = wrapper!.findAll("input");
  await inputs[0]!.setValue("ali@gmail.com");
  await inputs[1]!.setValue("password-123");
  await wrapper!.get("form").trigger("submit");
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  i18n.global.locale.value = "en";
  givenRegistration("open");
  api.previewJoinToken.mockResolvedValue({ projectName: "Acme" });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe("public access settings", () => {
  const Probe = defineComponent(() => {
    const { access } = usePublicSettings();
    const text = computed(() => JSON.stringify(access.value));
    return () => h("pre", text.value);
  });

  it.each([
    ["pending", () => api.read.mockReturnValue(new Promise(() => undefined))],
    ["failed", () => api.read.mockRejectedValue(new Error("offline"))],
  ])("are the defaults while the read is %s", async (_label, arrange) => {
    arrange();

    await render(Probe);

    expect(JSON.parse(wrapper!.text())).toEqual(DEFAULT_ACCESS);
  });

  it.each<SystemSettingGroup>(["access", "files"])(
    "are read again after the %s group is saved",
    async (group) => {
      api.patchSystemSettings.mockResolvedValue({});
      let save!: () => Promise<void>;
      await render(
        defineComponent(() => {
          save = useSettingsSave(
            {
              group,
              patch: computed(() => ({ registration: "closed" })),
              invalidFields: computed(() => new Set<string>()),
              changes: computed(() => []),
              reset: () => undefined,
            },
            { title: "", labels: {} },
          ).save;
          return () => null;
        }),
      );
      const invalidate = vi.spyOn(queryClient, "invalidateQueries");

      save();
      await flushPromises();

      expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.system.public });
    },
  );
});

describe("sign-in page", () => {
  it.each<[RegistrationMode, string, number]>([
    ["open", "/login", 1],
    ["open", "/login?redirect=/join/abc", 1],
    ["invitation", "/login", 0],
    ["invitation", "/login?redirect=/projects", 0],
    ["invitation", "/login?redirect=/join/abc", 1],
    ["closed", "/login", 0],
    ["closed", "/login?redirect=/join/abc", 0],
  ])("in %s mode at %s offers %i sign-up links", async (mode, path, count) => {
    givenRegistration(mode);

    await render(LoginView, path);

    expect(signUpLinks()).toHaveLength(count);
  });
});

describe("join screen", () => {
  it.each<[RegistrationMode, number, string]>([
    ["open", 1, "Sign in or create an account to join this project."],
    ["invitation", 1, "Sign in or create an account to join this project."],
    ["closed", 0, "Sign in to join this project."],
  ])("in %s mode offers %i sign-up buttons", async (mode, count, hint) => {
    givenRegistration(mode);

    await render(ProjectJoinView, "/join/abc");

    expect(signUpButtons()).toHaveLength(count);
    expect(wrapper!.text()).toContain(hint);
    expect(wrapper!.text()).toContain("Sign in");
  });

  it.each<[RegistrationMode, number]>([
    ["open", 1],
    ["invitation", 0],
    ["closed", 0],
  ])("for a dead link in %s mode offers %i sign-up buttons", async (mode, count) => {
    givenRegistration(mode);
    api.previewJoinToken.mockRejectedValue(new Error("gone"));

    await render(ProjectJoinView, "/join/abc");

    expect(signUpButtons()).toHaveLength(count);
  });
});

describe("registration page", () => {
  it.each<[RegistrationMode, string]>([
    ["invitation", "You need an invitation"],
    ["closed", "Sign-up is closed"],
  ])("in %s mode without a join redirect explains and shows no form", async (mode, title) => {
    givenRegistration(mode);

    await render(RegisterView, "/register");

    expect(wrapper!.get("h1").text()).toBe(title);
    expect(wrapper!.find("form").exists()).toBe(false);
    expect(wrapper!.find('a[href="/login"]').exists()).toBe(true);
  });

  it.each<[RegistrationMode, string]>([
    ["open", "/register"],
    ["open", "/register?redirect=/join/abc"],
    ["invitation", "/register?redirect=/join/abc"],
    ["closed", "/register?redirect=/join/abc"],
  ])("in %s mode at %s shows the form", async (mode, path) => {
    givenRegistration(mode);

    await render(RegisterView, path);

    expect(wrapper!.find("form").exists()).toBe(true);
  });

  it("sends the join token and returns to the join screen", async () => {
    givenRegistration("invitation");
    api.register.mockResolvedValue({ user: { id: "u1" } });
    await render(RegisterView, "/register?redirect=/join/abc");

    await fillAndSubmit();

    expect(api.register).toHaveBeenCalledWith({
      email: "ali@gmail.com",
      password: "password-123",
      joinToken: "abc",
    });
    expect(router.currentRoute.value.fullPath).toBe("/join/abc");
  });

  it("sends no token without a join redirect", async () => {
    api.register.mockResolvedValue({ user: { id: "u1" } });
    await render(RegisterView, "/register");

    await fillAndSubmit();

    expect(api.register.mock.calls[0]?.[0]?.joinToken).toBeUndefined();
  });

  it.each([
    [ErrorCode.EMAIL_DOMAIN_NOT_ALLOWED, 422],
    [ErrorCode.REGISTRATION_CLOSED, 403],
    [ErrorCode.REGISTRATION_INVITE_REQUIRED, 403],
  ])("shows the translated message for %s and keeps the input", async (code, status) => {
    const error = new AxiosError("rejected");
    // Test double: the panel reads only the status and the problem body.
    error.response = {
      status,
      data: { type: "about:blank", title: "Rejected", status, detail: "raw", code, traceId: "t" },
    } as AxiosResponse;
    api.register.mockRejectedValue(error);
    await render(RegisterView, "/register");

    await fillAndSubmit();

    expect(wrapper!.text()).toContain(i18n.global.t(`errors.${code}`));
    expect(wrapper!.text()).not.toContain(`errors.${code}`);
    expect(wrapper!.findAll("input")[0]!.element.value).toBe("ali@gmail.com");
  });
});

describe("a rate limited request", () => {
  function tooManyRequests(): AxiosError {
    const error = new AxiosError("rejected");
    // Test double: the panel reads only the status and the problem body.
    error.response = {
      status: 429,
      data: {
        type: "about:blank",
        title: "Rejected",
        status: 429,
        detail: "raw server detail",
        code: "RATE_LIMITED",
        traceId: "t1",
      },
    } as AxiosResponse;
    return error;
  }

  it.each([
    ["sign-in", LoginView, "/login", api.login],
    ["registration", RegisterView, "/register", api.register],
  ] as const)("is explained on %s and keeps the input", async (_label, view, path, call) => {
    call.mockRejectedValue(tooManyRequests());
    await render(view, path);

    await fillAndSubmit();

    expect(wrapper!.get("[role='alert']").text()).toContain("Too many requests. Please slow down.");
    expect(wrapper!.text()).not.toContain("raw server detail");
    expect(wrapper!.findAll("input").map((input) => input.element.value)).toEqual(
      expect.arrayContaining(["ali@gmail.com", "password-123"]),
    );
  });
});
