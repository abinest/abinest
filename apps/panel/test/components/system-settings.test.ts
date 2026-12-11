import {
  ErrorCode,
  SYSTEM_SETTING_GROUPS,
  type SystemSettingGroup,
  systemSettingDefaults,
  type SystemSettings,
  systemSettingSecretFields,
  type SystemSettingsResponse,
  type UpdateStatus,
} from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { NSelect } from "naive-ui";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import SystemSettingsView from "@/views/settings/SystemSettingsView.vue";

const api = vi.hoisted(() => ({
  getSystemSettings: vi.fn(),
  patchSystemSettings: vi.fn(),
  sendTestMail: vi.fn(),
  getUpdateStatus: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock("@/api/system.api", () => ({ systemApi: api }));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

type Overrides = { [G in SystemSettingGroup]?: Partial<SystemSettings[G]> };

function response(
  overrides: Overrides = {},
  extra: { runtime?: Partial<SystemSettingsResponse["runtime"]> } = {},
): SystemSettingsResponse {
  const settings = Object.fromEntries(
    SYSTEM_SETTING_GROUPS.map((group) => [
      group,
      {
        ...systemSettingDefaults(group),
        ...Object.fromEntries(
          systemSettingSecretFields(group).map((field: string) => [field, { state: "unset" }]),
        ),
        ...overrides[group],
      },
    ]),
  );
  return {
    // Safe: one entry per group, built from the contract defaults.
    settings: settings as unknown as SystemSettings,
    runtime: {
      version: "0.2.0",
      nodeEnv: "production",
      storageDriver: "fs",
      notificationBackend: "redis",
      realtimeRedisEnabled: false,
      callsConfigured: true,
      ...extra.runtime,
    },
  };
}

const unknownUpdate: UpdateStatus = {
  status: "unknown",
  current: "0.2.0",
  latest: null,
  releaseUrl: null,
  checkedAt: null,
};

function problem(code: ErrorCode, status: number): AxiosError {
  const error = new AxiosError("rejected");
  // Test double: the panel reads only the status and the problem body.
  error.response = {
    status,
    data: {
      type: "about:blank",
      title: "Rejected",
      status,
      detail: "raw server detail",
      code,
      traceId: "t1",
    },
  } as AxiosResponse;
  return error;
}

let wrapper: VueWrapper | undefined;

async function open(tab: string, data: SystemSettingsResponse = response()) {
  api.getSystemSettings.mockResolvedValue(data);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/settings", name: "settings", component: SystemSettingsView },
      { path: "/elsewhere", name: "elsewhere", component: { render: () => h("p") } },
    ],
  });
  await router.push({ path: "/settings", query: { tab } });
  const pinia = createPinia();
  setActivePinia(pinia);
  // Test double: the email tab reads only the address.
  useAuthStore().setUser({ id: "u1", email: "ada@example.com", role: "ADMIN" } as never);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const mounted = mount(
    { render: () => h(RouterView) },
    {
      global: { plugins: [i18n, pinia, router, [VueQueryPlugin, { queryClient }]] },
      attachTo: document.body,
    },
  );
  wrapper = mounted;
  await settle();
  return { wrapper: mounted, router, queryClient };
}

/** TanStack Query delivers cache updates on a macrotask. */
async function settle(): Promise<void> {
  await flushPromises();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await flushPromises();
}

function find(selector: string): DOMWrapper<Element> {
  const found = wrapper?.find(selector);
  if (!found?.exists()) {
    throw new Error(`missing ${selector}`);
  }
  return found;
}

const input = (field: string) => find(`.${field} input`) as DOMWrapper<HTMLInputElement>;

async function type(field: string, value: string): Promise<void> {
  await input(field).setValue(value);
  await settle();
}

async function click(selector: string): Promise<void> {
  await find(`.${selector}`).trigger("click");
  await settle();
}

async function toggle(field: string): Promise<void> {
  await switchControl(field).trigger("click");
  await settle();
}

const isDisabled = (selector: string) => find(selector).attributes("disabled") !== undefined;
const switchControl = (field: string) => find(`.${field} .n-switch`);
const switchDisabled = (field: string) => switchControl(field).classes("n-switch--disabled");

/** The save bar is only rendered while something is unsaved. */
const saveDisabled = () => {
  const button = wrapper?.find(".settings-save-all");
  return !button?.exists() || button.attributes("disabled") !== undefined;
};

async function save(): Promise<void> {
  await find(".settings-save-all").trigger("click");
  await settle();
}

const changeRows = async () => {
  await find(".settings-save-bar .n-collapse-item__header-main").trigger("click");
  return wrapper?.findAll(".settings-change").map((row) => row.text().replace(/\s+/g, " ")) ?? [];
};

async function answer(button: "Keep editing" | "Discard changes"): Promise<void> {
  const found = [...document.body.querySelectorAll(".n-dialog button")].find(
    (item) => item.textContent.trim() === button,
  );
  if (!found) {
    throw new Error(`no ${button} button`);
  }
  await new DOMWrapper(found).trigger("click");
  await settle();
}

async function selectTab(label: string): Promise<void> {
  await wrapper
    ?.findAll(".n-tabs-tab")
    .find((item) => item.text() === label)
    ?.trigger("click");
  await settle();
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getUpdateStatus.mockResolvedValue(unknownUpdate);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("saving a group", () => {
  it("shows the save bar only while a field differs from the stored value", async () => {
    await open("security");
    expect(wrapper?.find(".settings-save-bar").exists()).toBe(false);

    await type("field-ttl-days", "30");
    expect(saveDisabled()).toBe(false);

    await type("field-ttl-days", "7");
    expect(wrapper?.find(".settings-save-bar").exists()).toBe(false);
  });

  it("lists each change with its old and new value", async () => {
    await open("security");

    await type("field-ttl-days", "30");
    await toggle("field-email-verification");
    await type("field-min-length", "12");

    expect(await changeRows()).toEqual(
      expect.arrayContaining([expect.stringMatching(/7\s*→\s*30/)]),
    );
    expect(wrapper?.findAll(".settings-change")).toHaveLength(2);
  });

  it("drops every change with Discard", async () => {
    await open("security");
    await type("field-ttl-days", "30");

    await find(".settings-discard").trigger("click");
    await settle();

    expect(input("field-ttl-days").element.value).toBe("7");
    expect(wrapper?.find(".settings-save-bar").exists()).toBe(false);
    expect(api.patchSystemSettings).not.toHaveBeenCalled();
  });

  it("sends only the changed fields and shows what the API returned", async () => {
    await open("security");
    api.patchSystemSettings.mockResolvedValue({ sessionTtlDays: 31, sessionIdleHours: 12 });

    await type("field-ttl-days", "30");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["security", { sessionTtlDays: 30 }]]);
    expect(input("field-ttl-days").element.value).toBe("31");
    expect(saveDisabled()).toBe(true);
    expect(toast.success).toHaveBeenCalledWith("Settings saved.");
  });

  it("keeps the input and shows the translated code on a 422", async () => {
    await open("security");
    api.patchSystemSettings.mockRejectedValue(problem(ErrorCode.VALIDATION_FAILED, 422));

    await type("field-ttl-days", "30");
    await save();

    expect(input("field-ttl-days").element.value).toBe("30");
    expect(saveDisabled()).toBe(false);
    expect(wrapper?.text()).toContain("Please check the highlighted fields.");
    expect(wrapper?.text()).not.toContain("raw server detail");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each([
    ["a value out of range", "field-ttl-days", "999", "Enter a whole number from 1 to 365."],
    ["a broken cross-field rule", "field-idle-hours", "200", "cannot be longer than the time"],
    ["a cleared number", "field-ttl-days", "", "Enter a whole number from 1 to 365."],
  ])("blocks %s before sending", async (_label, field, value, text) => {
    await open("security");

    await type(field, value);
    await input(field).trigger("blur");
    await settle();

    expect(wrapper?.text()).toContain(text);
    expect(saveDisabled()).toBe(true);
    expect(api.patchSystemSettings).not.toHaveBeenCalled();
  });

  it("stays on a changed tab until the admin answers, and keeps the input", async () => {
    const { router } = await open("general");
    await type("field-app-name", "Acme");

    await selectTab("Files");
    expect(router.currentRoute.value.query.tab).toBe("general");

    await answer("Keep editing");
    expect(router.currentRoute.value.query.tab).toBe("general");
    expect(input("field-app-name").element.value).toBe("Acme");
  });

  it("switches tabs after Discard changes and forgets the input", async () => {
    const { router } = await open("general");
    const stored = input("field-app-name").element.value;
    await type("field-app-name", "Acme");

    await selectTab("Files");
    await answer("Discard changes");

    expect(router.currentRoute.value.query.tab).toBe("files");
    expect(wrapper?.find(".settings-save-bar").exists()).toBe(false);
    await selectTab("General");
    expect(input("field-app-name").element.value).toBe(stored);
  });

  it("asks before leaving the page with unsaved changes", async () => {
    const { router } = await open("general");
    await type("field-app-name", "Acme");

    void router.push("/elsewhere");
    await settle();
    expect(router.currentRoute.value.path).toBe("/settings");

    await answer("Discard changes");
    expect(router.currentRoute.value.path).toBe("/elsewhere");
  });

  it("marks the plugin list stale after the registry changes", async () => {
    const { queryClient } = await open("plugins");
    queryClient.setQueryData(["plugins", "list"], { plugins: [] });
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.plugins,
      registryRepo: "acme/registry",
    });

    await type("field-registry-repo", "acme/registry");
    await save();

    expect(queryClient.getQueryState(["plugins", "list"])?.isInvalidated).toBe(true);
  });

  it("saves every changed General group with one Save", async () => {
    await open("general");
    api.patchSystemSettings.mockImplementation((group: string) =>
      Promise.resolve(group === "general" ? { appName: "Acme" } : { checkEnabled: false }),
    );

    await type("field-app-name", "Acme");
    await toggle("field-update-check");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual(
      expect.arrayContaining([
        ["general", { appName: "Acme" }],
        ["updates", { checkEnabled: false }],
      ]),
    );
    expect(api.patchSystemSettings).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("reports no success when one of the groups fails, and keeps only that change", async () => {
    await open("general");
    api.patchSystemSettings.mockImplementation((group: string) =>
      group === "general"
        ? Promise.resolve({ appName: "Acme" })
        : Promise.reject(problem(ErrorCode.VALIDATION_FAILED, 422)),
    );

    await type("field-app-name", "Acme");
    await toggle("field-update-check");
    await save();

    expect(toast.success).not.toHaveBeenCalled();
    expect(await changeRows()).toHaveLength(1);
    expect(find(".settings-save-bar").text()).toContain("Please check the highlighted fields.");
  });

  it.each([
    ["general", "field-app-name", ["system", "public"]],
    ["calls", "field-calls-enabled", ["system", "public"]],
  ])("marks what the %s group changes elsewhere as stale", async (group, field, key) => {
    const { queryClient } = await open("general");
    queryClient.setQueryData(key, {});
    api.patchSystemSettings.mockResolvedValue(
      group === "general" ? { appName: "Acme" } : { enabled: false },
    );

    await (group === "general" ? type(field, "Acme") : toggle(field));
    await save();

    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it("asks to save before a test while the mail settings have changes", async () => {
    await open("email", response({ mail: { enabled: true, host: "smtp.example.com" } }));
    expect(wrapper?.text()).toContain("A test goes to ada@example.com.");

    await type("field-mail-host", "other.example.com");

    expect(wrapper?.text()).toContain("Save your changes before sending a test.");
    expect(wrapper?.findAll(".settings-save-all")).toHaveLength(1);
  });

  it("falls back to General for an unknown tab", async () => {
    await open("nope");

    expect(input("field-app-name").element.value).toBe("abinest");
  });
});

describe("voice calls setting", () => {
  const isOn = () => switchControl("field-calls-enabled").classes("n-switch--active");

  it("is off, disabled and explained when LiveKit is not configured", async () => {
    await open("general", response({}, { runtime: { callsConfigured: false } }));

    expect(isOn()).toBe(false);
    expect(switchDisabled("field-calls-enabled")).toBe(true);
    expect(find(".field-calls-enabled").text()).toContain("not set up on this server");
    await toggle("field-calls-enabled");
    expect(saveDisabled()).toBe(true);
  });

  it("shows the stored value and sends only the calls group", async () => {
    await open("general");
    api.patchSystemSettings.mockResolvedValue({ enabled: false });
    expect(isOn()).toBe(true);
    expect(find(".field-calls-enabled").text()).toContain("blocks new calls only");

    await toggle("field-calls-enabled");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["calls", { enabled: false }]]);
    expect(isOn()).toBe(false);
  });
});

describe("log level setting", () => {
  const select = () => wrapper!.findComponent(NSelect);
  const options = () => select().props("options") as { label: string; value: string }[];

  async function choose(value: string): Promise<void> {
    select().vm.$emit("update:value", value);
    await settle();
  }

  it("shows the server default for a null level and offers no silent level", async () => {
    await open("general");

    expect(find(".field-log-level").text()).toContain("Default");
    expect(wrapper?.text()).toContain("Uses the level chosen on the server.");
    expect(options().map((option) => option.label)).toEqual([
      "Default",
      "Critical failures only",
      "Errors only",
      "Errors and warnings",
      "Standard",
      "Detailed",
      "Everything (very large logs)",
    ]);
    expect(options().map((option) => option.value)).toEqual([
      "default",
      "fatal",
      "error",
      "warn",
      "info",
      "debug",
      "trace",
    ]);
  });

  it("sends a selected level for the diagnostics group only", async () => {
    await open("general");
    api.patchSystemSettings.mockResolvedValue({ logLevel: "debug" });

    await choose("debug");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["diagnostics", { logLevel: "debug" }]]);
    expect(find(".field-log-level").text()).toContain("Detailed");
  });

  it("sends null when going back to the server default", async () => {
    await open("general", response({ diagnostics: { logLevel: "debug" } }));
    api.patchSystemSettings.mockResolvedValue({ logLevel: null });

    await choose(options()[0]!.value);
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["diagnostics", { logLevel: null }]]);
    expect(find(".field-log-level").text()).toContain("Default");
  });
});

describe("secret fields", () => {
  const withState = (state: "unset" | "set" | "unreadable") =>
    response({ mail: { password: { state } } });
  const password = () => input("field-mail-password");

  it.each([
    ["unset", "Not set", "No value is stored.", false],
    ["set", "Set", "Leave empty to keep the stored value.", true],
    ["unreadable", "Needs re-entry", "Enter it again.", true],
  ] as const)("shows the %s state without a value", async (state, label, hint, removable) => {
    await open("email", withState(state));

    expect(password().element.value).toBe("");
    expect(find(".field-mail-password .secret-field-state").text()).toBe(label);
    expect(find(".field-mail-password").text()).toContain(hint);
    expect(wrapper?.find(".field-mail-password .secret-field-remove").exists()).toBe(removable);
  });

  it("sends a typed password and empties the input afterwards", async () => {
    await open("email", withState("unset"));
    api.patchSystemSettings.mockResolvedValue(withState("set").settings.mail);

    await type("field-mail-password", "hunter2");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["mail", { password: "hunter2" }]]);
    expect(password().element.value).toBe("");
    expect(find(".field-mail-password .secret-field-state").text()).toBe("Set");
  });

  it("lists a typed password without showing it", async () => {
    await open("email", withState("unset"));

    await type("field-mail-password", "hunter2");

    expect(await changeRows()).toEqual([expect.stringContaining("••••••")]);
    expect(find(".settings-save-bar").text()).not.toContain("hunter2");
  });

  it("keeps the stored value when the input is emptied again", async () => {
    await open("email", withState("set"));

    await type("field-mail-password", "x");
    await type("field-mail-password", "");

    expect(saveDisabled()).toBe(true);
  });

  it("sends null for Remove, and Undo takes it back", async () => {
    await open("email", withState("set"));
    api.patchSystemSettings.mockResolvedValue(withState("unset").settings.mail);

    await click("field-mail-password .secret-field-remove");
    expect(find(".field-mail-password").text()).toContain("removed when you save");
    await click("field-mail-password .secret-field-undo");
    expect(saveDisabled()).toBe(true);

    await click("field-mail-password .secret-field-remove");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["mail", { password: null }]]);
  });

  it.each([
    ["email", "field-mail-password"],
    ["plugins", "field-registry-token"],
  ])("keeps the %s secret editable with no key hint", async (tab, field) => {
    await open(tab);

    expect(input(field).element.disabled).toBe(false);
    expect(find(`.${field}`).text()).toContain("No value is stored.");
  });
});

describe("email tab", () => {
  const mailOn = () => response({ mail: { enabled: true, host: "smtp.example.com" } });

  it("keeps the test action off while the stored mail is off", async () => {
    await open("email");
    expect(isDisabled(".settings-test-mail")).toBe(true);

    await toggle("field-mail-enabled");
    await type("field-mail-host", "smtp.example.com");

    expect(isDisabled(".settings-test-mail")).toBe(true);
  });

  it("keeps the test action off while there are unsaved changes", async () => {
    await open("email", mailOn());
    expect(isDisabled(".settings-test-mail")).toBe(false);

    await type("field-mail-host", "other.example.com");

    expect(isDisabled(".settings-test-mail")).toBe(true);
  });

  it("confirms a sent test with the admin's address", async () => {
    await open("email", mailOn());
    api.sendTestMail.mockResolvedValue(undefined);

    await click("settings-test-mail");

    expect(api.sendTestMail).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Test email sent to ada@example.com.");
  });

  it("shows the translated code when the test fails", async () => {
    await open("email", mailOn());
    api.sendTestMail.mockRejectedValue(problem(ErrorCode.MAIL_SEND_FAILED, 502));

    await click("settings-test-mail");

    expect(find(".settings-test-error").text()).toBe(
      "Failed to send email. Please try again later.",
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("requires a host while mail is on", async () => {
    await open("email");

    await toggle("field-mail-enabled");

    expect(wrapper?.text()).toContain("Enter the server address.");
    expect(saveDisabled()).toBe(true);
  });
});

describe("notifications tab", () => {
  const mailOn = () => response({ mail: { enabled: true, host: "smtp.example.com" } });

  it("disables notification email while mail is off and says why", async () => {
    await open("notifications");

    expect(switchDisabled("field-notification-email")).toBe(true);
    expect(wrapper?.text()).toContain("Turn on and save email sending first.");
    expect(wrapper?.text()).toContain("Notifications always appear in the app.");
    expect(wrapper?.findAll(".n-switch")).toHaveLength(1);
  });

  it("enables notification email once mail is enabled and saved on the email tab", async () => {
    await open("email");
    api.patchSystemSettings.mockResolvedValue(mailOn().settings.mail);

    await toggle("field-mail-enabled");
    await type("field-mail-host", "smtp.example.com");
    await save();
    await selectTab("Notifications");

    expect(switchDisabled("field-notification-email")).toBe(false);
  });
});

describe("notifications to email link", () => {
  it("opens the email tab from the disabled switch", async () => {
    const { router } = await open("notifications");

    await click("settings-open-email");

    expect(router.currentRoute.value.query.tab).toBe("email");
  });
});

describe("about tab", () => {
  it("shows the environment read-only, with no inputs or switches", async () => {
    await open("about");

    const about = find(".settings-about");
    expect(about.text()).toContain("0.2.0");
    expect(about.text()).toContain("Production");
    expect(about.text()).toContain("Off");
    expect(about.text()).toContain("Queued. Failed deliveries are retried.");
    expect(about.text()).not.toMatch(/NODE_ENV|Redis|API process/);
    expect(about.findAll("input, textarea, select, [role='switch'], .n-switch")).toHaveLength(0);
    expect(about.text()).not.toContain("Updates");
  });

  it.each([
    ["fs", "On this server", "Separate storage service"],
    ["s3", "Separate storage service", "On this server"],
  ] as const)("names the %s storage driver", async (storageDriver, shown, hidden) => {
    await open("about", response({}, { runtime: { storageDriver } }));

    const about = find(".settings-about");
    expect(about.text()).toContain(shown);
    expect(about.text()).not.toContain(hidden);
  });

  it("shows a server mode it has no name for as it is", async () => {
    await open("about", response({}, { runtime: { nodeEnv: "staging" as never } }));

    expect(find(".settings-about").text()).toContain("staging");
  });

  it("describes in-process delivery without mentioning retries", async () => {
    await open("about", response({}, { runtime: { notificationBackend: "in-process" } }));

    expect(find(".settings-about").text()).toContain("Sent directly by the server.");
    expect(find(".settings-about").text()).not.toMatch(/retr|queue/i);
  });

  it("shows an available release when the status is known", async () => {
    api.getUpdateStatus.mockResolvedValue({
      status: "available",
      current: "0.2.0",
      latest: "0.3.0",
      releaseUrl: "https://example.com/releases/0.3.0",
      checkedAt: "2026-11-26T00:00:00.000Z",
    });
    await open("about");

    expect(find(".settings-about").text()).toContain("abinest 0.3.0 is available.");
  });
});

describe("settings text", () => {
  function strings(value: unknown): string[] {
    return typeof value === "string" ? [value] : Object.values(value as object).flatMap(strings);
  }

  it.each(["en", "tr"] as const)("names no environment variable or component in %s", (locale) => {
    const { systemSettings } = i18n.global.getLocaleMessage(locale) as Record<string, unknown>;

    for (const text of strings(systemSettings)) {
      expect(text).not.toMatch(/[A-Z]+_[A-Z]+|LiveKit|Redis|\bAPI\b|MiB/);
    }
  });
});

describe("files tab", () => {
  const MIB = 1_048_576;
  const filesWith = (files: Overrides["files"]) => response({ files });

  async function choose(group: string, option: "unlimited" | "limited"): Promise<void> {
    const radios = find(`.${group}`).findAll("input[type='radio']");
    await radios[option === "unlimited" ? 0 : 1]?.setValue();
    await settle();
  }

  const selected = (group: string) =>
    find(`.${group}`)
      .findAll("input[type='radio']")
      .map((radio) => (radio.element as HTMLInputElement).checked);
  const listed = () => wrapper?.findAll(".extension-item").map((item) => item.text()) ?? [];
  const text = () => wrapper?.text() ?? "";

  async function addExtension(entry: string): Promise<void> {
    await type("field-extension", entry);
    await click("extension-add");
  }

  async function removeExtension(extension: string): Promise<void> {
    await find(`[aria-label="Remove ${extension}"]`).trigger("click");
    await settle();
  }

  it("shows the defaults with nothing to save and warns that anything can be uploaded", async () => {
    await open("files");

    expect(input("field-max-size").element.value).toBe("10");
    expect(selected("field-types-mode")).toEqual([true, false]);
    expect(selected("field-attachments-mode")).toEqual([true, false]);
    expect(wrapper?.find(".field-max-attachments").exists()).toBe(false);
    expect(wrapper?.find(".field-extension").exists()).toBe(false);
    expect(saveDisabled()).toBe(true);
    expect(text()).toContain("People can upload any file, including programs.");
    expect(text()).toContain("What is inside them is not checked.");
  });

  it("is reachable from its tab, which stays in the URL", async () => {
    const { router } = await open("general");

    await selectTab("Files");

    expect(router.currentRoute.value.query.tab).toBe("files");
    expect(find(".field-max-size").isVisible()).toBe(true);
  });

  it("sends the size in bytes and reads the public settings again", async () => {
    const { queryClient } = await open("files");
    queryClient.setQueryData(["system", "public"], {});
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.files,
      maxByteSize: 25 * MIB,
    });

    await type("field-max-size", "25");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["files", { maxByteSize: 25 * MIB }]]);
    expect(input("field-max-size").element.value).toBe("25");
    expect(queryClient.getQueryState(["system", "public"])?.isInvalidated).toBe(true);
  });

  it("rounds a stored size for display without changing it", async () => {
    await open("files", filesWith({ maxByteSize: 1_500_000 }));

    expect(input("field-max-size").element.value).toBe("1.43");
    await input("field-max-size").trigger("blur");
    await settle();
    expect(saveDisabled()).toBe(true);
  });

  it("accepts the largest size and warns that very large files can crash the server", async () => {
    await open("files");

    await type("field-max-size", "2047");

    expect(saveDisabled()).toBe(false);
    expect(text()).toContain("can crash the server");
  });

  it.each(["2048", "0.5"])("blocks a size of %s and shows the range", async (size) => {
    await open("files");

    await type("field-max-size", size);

    expect(saveDisabled()).toBe(true);
    expect(text()).toContain("Enter a size from 1 to 2047 MB.");
  });

  it("normalizes entries, ignores duplicates and sends the list", async () => {
    await open("files");
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.files,
      allowedExtensions: ["heic", "7z"],
    });

    await choose("field-types-mode", "limited");
    await addExtension(" .HEIC ");
    await addExtension("heic");
    await input("field-extension").setValue("7z");
    await input("field-extension").trigger("keydown", { key: "Enter" });
    await settle();

    expect(listed()).toEqual(["heic", "7z"]);
    expect(input("field-extension").element.value).toBe("");
    expect(api.patchSystemSettings).not.toHaveBeenCalled();
    expect(text()).not.toContain("People can upload any file");

    await save();
    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["files", { allowedExtensions: ["heic", "7z"] }],
    ]);
  });

  it.each(["tar.gz", "..pdf", "p df", "-x", "a".repeat(33)])(
    "rejects the entry '%s' and keeps it for editing",
    async (entry) => {
      await open("files", filesWith({ allowedExtensions: ["pdf"] }));

      await addExtension(entry);

      expect(listed()).toEqual(["pdf"]);
      expect(input("field-extension").element.value).toBe(entry);
      expect(text()).toContain("Leave out dots.");
      expect(saveDisabled()).toBe(true);
    },
  );

  it("blocks an empty list and says one extension is needed", async () => {
    await open("files");

    await choose("field-types-mode", "limited");

    expect(saveDisabled()).toBe(true);
    expect(text()).toContain("Add at least one extension.");
  });

  it("stays unchanged when a list is restored", async () => {
    await open("files", filesWith({ allowedExtensions: ["pdf", "png"] }));

    await removeExtension("pdf");
    expect(saveDisabled()).toBe(false);
    await addExtension("pdf");
    expect(listed()).toEqual(["png", "pdf"]);
    expect(saveDisabled()).toBe(true);

    await choose("field-types-mode", "unlimited");
    expect(saveDisabled()).toBe(false);
    await choose("field-types-mode", "limited");
    expect(saveDisabled()).toBe(true);
  });

  it("brings back the edited list after trying all types", async () => {
    await open("files");

    await choose("field-types-mode", "limited");
    await addExtension("zip");
    await choose("field-types-mode", "unlimited");
    expect(saveDisabled()).toBe(true);
    await choose("field-types-mode", "limited");

    expect(listed()).toEqual(["zip"]);
  });

  it("sends null for both limits when they are lifted", async () => {
    await open("files", filesWith({ allowedExtensions: ["pdf"], maxAttachments: 3 }));
    api.patchSystemSettings.mockResolvedValue(response().settings.files);

    await choose("field-types-mode", "unlimited");
    await choose("field-attachments-mode", "unlimited");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["files", { allowedExtensions: null, maxAttachments: null }],
    ]);
  });

  it("starts a new attachment limit with a value and sends the typed one", async () => {
    await open("files");
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.files,
      maxAttachments: 4,
    });

    await choose("field-attachments-mode", "limited");
    expect(input("field-max-attachments").element.value).toBe("10");
    await type("field-max-attachments", "4");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["files", { maxAttachments: 4 }]]);
  });

  it.each(["", "0", "1.5"])(
    "never saves an attachment limit of '%s' as unlimited",
    async (value) => {
      await open("files", filesWith({ maxAttachments: 3 }));

      await type("field-max-attachments", value);
      await input("field-max-attachments").trigger("blur");
      await settle();

      expect(selected("field-attachments-mode")).toEqual([false, true]);
      expect(saveDisabled()).toBe(true);
      expect(text()).toContain("Enter a whole number, 1 or higher.");
    },
  );
});

describe("access tab", () => {
  const accessWith = (access: Overrides["access"]) => response({ access });
  const radios = (group: string) =>
    find(`.${group}`)
      .findAll("input[type='radio']")
      .map((radio) => (radio.element as HTMLInputElement).checked);
  const listed = () =>
    wrapper?.findAll(".access-domains .extension-item").map((item) => item.text()) ?? [];
  const text = () => wrapper?.text() ?? "";
  const duration = () => find(".field-max-duration").text();

  async function choose(group: string, index: number): Promise<void> {
    await find(`.${group}`).findAll("input[type='radio']")[index]?.setValue();
    await settle();
  }

  async function addDomain(entry: string): Promise<void> {
    await type("field-extension", entry);
    await click("extension-add");
  }

  beforeEach(() => {
    i18n.global.locale.value = "en";
  });

  it("shows the defaults with nothing to save", async () => {
    await open("access");

    expect(radios("field-registration")).toEqual([true, false, false]);
    expect(radios("field-domains-mode")).toEqual([true, false]);
    expect(radios("field-project-creation")).toEqual([true, false]);
    expect(duration()).toBe("Unlimited");
    expect(wrapper?.find(".access-domains").exists()).toBe(false);
    expect(saveDisabled()).toBe(true);
  });

  it("is reachable from its tab after General, which stays in the URL", async () => {
    const { router } = await open("general");

    await selectTab("Access");

    expect(router.currentRoute.value.query.tab).toBe("access");
    expect(find(".field-registration").isVisible()).toBe(true);
    expect(
      wrapper
        ?.findAll(".n-tabs-tab__label")
        .map((item) => item.text())
        .slice(0, 2),
    ).toEqual(["General", "Access"]);
  });

  it.each([
    ["en", "The part after @.", "without @ or *."],
    ["tr", "@ işaretinden sonraki kısım.", "@ veya * kullanma."],
  ])("shows the @ sign in the %s domain texts", async (locale, hint, rejection) => {
    i18n.global.locale.value = locale as "en" | "tr";
    await open("access", accessWith({ allowedEmailDomains: ["acme.com"] }));
    expect(text()).toContain(hint);

    await addDomain("*.acme.com");

    expect(text()).toContain(rejection);
  });

  it("explains what each setting does not do", async () => {
    await open("access");
    await choose("field-registration", 1);

    expect(text()).toContain("every project admin can create these links");
    expect(text()).toContain("People who already have one can still join projects with a link.");
    expect(text()).toContain("Email addresses are not verified");
    expect(text()).toContain("Also ends older links.");
  });

  it("sends only the changed fields and reads the public settings again", async () => {
    const { queryClient } = await open("access");
    queryClient.setQueryData(["system", "public"], {});
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.access,
      registration: "closed",
      projectCreation: "admins",
      maxJoinLinkDuration: "7d",
    });

    await choose("field-registration", 2);
    await choose("field-project-creation", 1);
    wrapper!.findComponent(NSelect).vm.$emit("update:value", "7d");
    await settle();
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["access", { registration: "closed", projectCreation: "admins", maxJoinLinkDuration: "7d" }],
    ]);
    expect(queryClient.getQueryState(["system", "public"])?.isInvalidated).toBe(true);
  });

  it("normalizes domains and sends the list", async () => {
    await open("access");
    api.patchSystemSettings.mockResolvedValue({
      ...response().settings.access,
      allowedEmailDomains: ["acme.com"],
    });

    await choose("field-domains-mode", 1);
    await addDomain(" @ACME.com");
    await addDomain("acme.com");

    expect(listed()).toEqual(["acme.com"]);
    await save();
    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["access", { allowedEmailDomains: ["acme.com"] }],
    ]);
  });

  it.each(["*.acme.com", "acme", "ali@acme.com", "acme..com"])(
    "rejects the domain '%s' and keeps it for editing",
    async (entry) => {
      await open("access", accessWith({ allowedEmailDomains: ["acme.com"] }));

      await addDomain(entry);

      expect(listed()).toEqual(["acme.com"]);
      expect(input("field-extension").element.value).toBe(entry);
      expect(text()).toContain("Enter a domain such as example.com");
      expect(saveDisabled()).toBe(true);
    },
  );

  it("blocks an empty list and says one domain is needed", async () => {
    await open("access");

    await choose("field-domains-mode", 1);

    expect(text()).toContain("Add at least one domain.");
    expect(saveDisabled()).toBe(true);
  });

  it("sends null when a stored list goes back to all domains", async () => {
    await open("access", accessWith({ allowedEmailDomains: ["acme.com"] }));
    api.patchSystemSettings.mockResolvedValue(response().settings.access);

    await choose("field-domains-mode", 0);
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["access", { allowedEmailDomains: null }]]);
  });
});

describe("password policy section", () => {
  const policyWith = (security: Overrides["security"]) => response({ security });
  const radios = (group: string) =>
    find(`.${group}`)
      .findAll("input[type='radio']")
      .map((radio) => (radio.element as HTMLInputElement).checked);
  const text = () => wrapper?.text() ?? "";

  async function choose(group: string, index: number): Promise<void> {
    await find(`.${group}`).findAll("input[type='radio']")[index]?.setValue();
    await settle();
  }

  beforeEach(() => {
    i18n.global.locale.value = "en";
  });

  it("shows the defaults with nothing to save", async () => {
    await open("security");

    expect(input("field-min-length").element.value).toBe("8");
    expect(radios("field-history-mode")).toEqual([false, true]);
    expect(input("field-history-count").element.value).toBe("5");
    expect(radios("field-expiry-mode")).toEqual([false, true]);
    expect(input("field-expiry-days").element.value).toBe("90");
    expect(saveDisabled()).toBe(true);
  });

  it("sends null when expiry is set to never", async () => {
    await open("security");
    api.patchSystemSettings.mockResolvedValue(response().settings.security);

    await choose("field-expiry-mode", 0);
    expect(wrapper?.find(".field-expiry-days").exists()).toBe(false);
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { passwordExpiryDays: null }],
    ]);
  });

  it("sends 0 when history is turned off", async () => {
    await open("security");
    api.patchSystemSettings.mockResolvedValue(response().settings.security);

    await choose("field-history-mode", 0);
    expect(wrapper?.find(".field-history-count").exists()).toBe(false);
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([["security", { passwordHistoryCount: 0 }]]);
  });

  it("shows never expires and no history when stored that way", async () => {
    await open("security", policyWith({ passwordExpiryDays: null, passwordHistoryCount: 0 }));

    expect(radios("field-expiry-mode")).toEqual([true, false]);
    expect(radios("field-history-mode")).toEqual([true, false]);
  });

  it("sends only the changed class switch", async () => {
    await open("security");
    api.patchSystemSettings.mockResolvedValue(response().settings.security);

    const firstClass = find(".field-min-length")
      .element.closest("form")
      ?.querySelector(".n-switch");
    await new DOMWrapper(firstClass!).trigger("click");
    await settle();
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { passwordRequireUppercase: true }],
    ]);
  });

  it("blocks a length below the fixed limit", async () => {
    await open("security");

    await type("field-min-length", "7");

    expect(text()).toContain("Enter a length from 8 to 128.");
    expect(saveDisabled()).toBe(true);
  });

  it("states what the settings do not do", async () => {
    await open("security");

    expect(text()).toContain("Nobody is asked to change a password they already have.");
    expect(text()).toContain("can only change their password until they do");
  });
});

describe("email verification setting", () => {
  const mailOn = { mail: { enabled: true, host: "smtp.example.com" } };

  it("is disabled while mail is off and says mail has to be enabled first", async () => {
    await open("security");

    expect(switchDisabled("field-email-verification")).toBe(true);
    expect(wrapper?.text()).toContain("Turn on email sending first.");
  });

  it("can be turned on once mail is enabled and sends only that field", async () => {
    await open("security", response(mailOn));
    api.patchSystemSettings.mockResolvedValue({
      ...systemSettingDefaults("security"),
      emailVerificationRequired: true,
    });

    expect(switchDisabled("field-email-verification")).toBe(false);
    await toggle("field-email-verification");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { emailVerificationRequired: true }],
    ]);
  });

  it("stays on and can be turned off while mail is off, saying it is not applied", async () => {
    await open("security", response({ security: { emailVerificationRequired: true } }));

    expect(switchDisabled("field-email-verification")).toBe(false);
    expect(wrapper?.text()).toContain("Email sending is off, so nobody is asked for a code.");

    api.patchSystemSettings.mockResolvedValue({
      ...systemSettingDefaults("security"),
      emailVerificationRequired: false,
    });
    await toggle("field-email-verification");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { emailVerificationRequired: false }],
    ]);
  });

  it("explains who is asked for a code and what turning it off does", async () => {
    await open("security", response(mailOn));

    const text = wrapper?.text() ?? "";
    expect(text).toContain("New people must enter a code we email them");
    expect(text).toContain("Signed-in people who have not verified are asked for a code");
    expect(text).toContain("lets them in again");
    expect(text).toContain("people who never verified stay unverified");
  });
});

describe("sign-in protection section", () => {
  beforeEach(() => {
    i18n.global.locale.value = "en";
  });

  it("shows the defaults with nothing to save", async () => {
    await open("security");

    expect(input("field-failed-logins").element.value).toBe("5");
    expect(input("field-lockout-minutes").element.value).toBe("15");
    expect(input("field-failed-logins-per-ip").element.value).toBe("50");
    expect(input("field-registrations-per-ip").element.value).toBe("5");
    expect(input("field-failed-password-changes").element.value).toBe("5");
    expect(saveDisabled()).toBe(true);
  });

  it.each([
    [
      "en",
      "Very low values can lock out real people, including you as the administrator.",
      "The block lasts as long as the sign-in block.",
    ],
    [
      "tr",
      "Çok düşük değerler, yönetici olarak sen dahil gerçek kullanıcıları engelleyebilir.",
      "Engel, giriş engeli kadar sürer.",
    ],
  ] as const)("warns about lockouts in %s", async (locale, warning, sharedBlock) => {
    i18n.global.locale.value = locale;
    await open("security");

    expect(find(".sign-in-warning").text()).toBe(warning);
    expect(wrapper?.text()).toContain(sharedBlock);
    i18n.global.locale.value = "en";
  });

  it("sends only the changed fields", async () => {
    await open("security");
    api.patchSystemSettings.mockResolvedValue(response().settings.security);

    await type("field-lockout-minutes", "30");
    await type("field-registrations-per-ip", "20");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { lockoutMinutes: 30, maxRegistrationsPerIp: 20 }],
    ]);
  });

  it.each([
    ["field-failed-logins", "1", "Enter a whole number from 3 to 10."],
    ["field-lockout-minutes", "31", "Enter 5 to 30 minutes."],
    ["field-failed-logins-per-ip", "19", "Enter a whole number from 20 to 1000."],
    ["field-registrations-per-ip", "0", "Enter a whole number from 1 to 1000."],
    ["field-failed-password-changes", "11", "Enter a whole number from 3 to 10."],
  ])("sends nothing while %s is %s", async (field, value, message) => {
    await open("security");

    await type(field, value);

    expect(wrapper?.text()).toContain(message);
    expect(saveDisabled()).toBe(true);
    expect(api.patchSystemSettings).not.toHaveBeenCalled();
  });
});

describe("security tab", () => {
  it("holds the session lifetime, email verification and the password policy together", async () => {
    await open("security");

    for (const field of [
      "field-ttl-days",
      "field-idle-hours",
      "field-email-verification",
      "field-min-length",
      "field-failed-logins",
    ]) {
      expect(wrapper?.find(`.${field}`).exists(), field).toBe(true);
    }
    const titles = wrapper?.findAll(".settings-section-title").map((item) => item.text());
    expect(titles).toEqual([
      "Staying signed in",
      "Email verification",
      "Password rules",
      "Reusing passwords",
      "Password expiry",
      "Sign-in protection",
    ]);
  });

  it("is no longer part of the General tab, and the old Passwords tab is gone", async () => {
    await open("general");

    expect(wrapper?.find(".field-ttl-days").exists()).toBe(false);
    expect(wrapper?.find(".field-email-verification").exists()).toBe(false);
    const labels = wrapper?.findAll(".n-tabs-tab").map((item) => item.text());
    expect(labels).toContain("Security");
    expect(labels).not.toContain("Passwords");
  });

  it("saves each section's changed fields and refreshes the public settings", async () => {
    const { queryClient } = await open("security");
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    api.patchSystemSettings.mockResolvedValue(response().settings.security);

    await type("field-ttl-days", "30");
    await type("field-min-length", "12");
    await save();

    expect(api.patchSystemSettings.mock.calls).toEqual([
      ["security", { sessionTtlDays: 30 }],
      ["security", { passwordMinLength: 12 }],
    ]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.system.public });
  });

  it("is reflected in the URL", async () => {
    const { router } = await open("general");

    await selectTab("Security");

    expect(router.currentRoute.value.query.tab).toBe("security");
  });

  it("is written in Turkish for a Turkish admin", async () => {
    i18n.global.locale.value = "tr";
    await open("security");

    expect(wrapper?.findAll(".n-tabs-tab").map((item) => item.text())).toContain("Güvenlik");
    i18n.global.locale.value = "en";
  });
});
