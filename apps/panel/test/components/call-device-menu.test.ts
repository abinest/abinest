import { DOMWrapper, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { activeCall } from "./call-fixtures";

import CallControls from "@/components/call/CallControls.vue";
import { AudioDeviceError, type CallMediaSignals, IDLE_CALL_SIGNALS } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({
  live: vi.fn(),
  start: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  hangUp: vi.fn(),
}));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params);

function device(kind: MediaDeviceKind, deviceId: string, label: string): MediaDeviceInfo {
  return { kind, deviceId, label, groupId: deviceId, toJSON: () => ({}) };
}

const devices: CallMediaSignals["devices"] = {
  audioinput: [
    device("audioinput", "built-in", "Built-in microphone"),
    device("audioinput", "usb:1", ""),
  ],
  audiooutput: [device("audiooutput", "speakers", "Desk speakers")],
};

describe("call device menu", () => {
  const session = {
    setMuted: vi.fn(),
    switchDevice: vi.fn(),
    setVisibleCameras: vi.fn(),
    disconnect: vi.fn(),
  };
  let wrapper: VueWrapper;

  beforeEach(async () => {
    vi.resetAllMocks();
    localStorage.clear();
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    i18n.global.locale.value = "en";
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue(session);
    session.switchDevice.mockResolvedValue(undefined);
    session.disconnect.mockResolvedValue(undefined);
    api.accept.mockResolvedValue({ call: activeCall("c1"), connection: { token: "t" } });
    await useCallStore().accept("c1");
    wrapper = mount(CallControls, {
      props: { dock: true },
      global: { plugins: [i18n] },
      attachTo: document.body,
    });
  });

  afterEach(() => {
    useCallStore().reset();
    wrapper.unmount();
    document.body.innerHTML = "";
  });

  async function signal(change: Partial<CallMediaSignals>): Promise<void> {
    const report = media.connectCallMedia.mock.lastCall![3] as (next: CallMediaSignals) => void;
    report({ ...IDLE_CALL_SIGNALS, devices, canSelectSpeaker: true, ...change });
    await flushPromises();
  }

  const trigger = () => wrapper.get("[data-action='devices']");
  const body = () => new DOMWrapper(document.body);
  const names = () =>
    body()
      .findAll(".call-device-name")
      .map((name) => name.text());
  const marked = () =>
    body()
      .findAll("[aria-current='true']")
      .map((option) => option.text());

  async function openMenu(): Promise<void> {
    await trigger().trigger("click");
    await flushPromises();
  }

  async function choose(name: string, index = 0): Promise<void> {
    const options = body()
      .findAll(".n-dropdown-option-body")
      .filter((option) => option.text() === name);
    await options[index]!.trigger("click");
    await flushPromises();
  }

  it("is offered only on the dock", () => {
    const compact = mount(CallControls, { global: { plugins: [i18n] } });

    expect(compact.find("[data-action='devices']").exists()).toBe(false);
    expect(wrapper.find("[data-action='devices']").exists()).toBe(true);
    compact.unmount();
  });

  it.each(["en", "tr"] as const)("lists both sections in %s", async (locale) => {
    i18n.global.locale.value = locale;
    await signal({});

    await openMenu();

    expect(trigger().attributes("aria-label")).toBe(t("calls.devices.label"));
    expect(body().text()).toContain(t("calls.devices.microphone"));
    expect(body().text()).toContain(t("calls.devices.speaker"));
    expect(names()).toEqual([
      t("calls.devices.systemDefault"),
      "Built-in microphone",
      t("calls.devices.unnamed", { number: 2 }),
      t("calls.devices.systemDefault"),
      "Desk speakers",
    ]);
  });

  it("has no speaker section where the output cannot be selected", async () => {
    await signal({ canSelectSpeaker: false });

    await openMenu();

    expect(body().text()).not.toContain(t("calls.devices.speaker"));
    expect(names()).not.toContain("Desk speakers");
  });

  it("marks System default while the call follows it", async () => {
    await signal({ activeDevices: { audioinput: "default" } });

    await openMenu();

    expect(marked()).toEqual([t("calls.devices.systemDefault"), t("calls.devices.systemDefault")]);
  });

  it("marks the device in use and follows the list while open", async () => {
    await signal({ activeDevices: { audioinput: "built-in", audiooutput: "speakers" } });
    await openMenu();
    expect(marked()).toEqual(["Built-in microphone", "Desk speakers"]);

    await signal({
      devices: {
        ...devices,
        audioinput: [...devices.audioinput, device("audioinput", "headset", "Headset")],
      },
    });

    expect(names()).toContain("Headset");
  });

  it("switches to the chosen device, keeping an id with a colon whole", async () => {
    await signal({});
    await openMenu();

    await choose(t("calls.devices.unnamed", { number: 2 }));

    expect(session.switchDevice).toHaveBeenCalledWith("audioinput", "usb:1");
  });

  it("switches the speaker back to System default", async () => {
    await signal({ activeDevices: { audiooutput: "speakers" } });
    await openMenu();

    await choose(t("calls.devices.systemDefault"), 1);

    expect(session.switchDevice).toHaveBeenCalledWith("audiooutput", "default");
  });

  it.each([
    ["audioinput", "Built-in microphone", "calls.devices.microphoneFailed"],
    ["audiooutput", "Desk speakers", "calls.devices.speakerFailed"],
  ] as const)("says that the %s device did not open", async (kind, name, key) => {
    session.switchDevice.mockRejectedValue(new AudioDeviceError(kind));
    await signal({});
    await openMenu();

    await choose(name);

    expect(toast.error).toHaveBeenCalledWith(t(key));
  });
});
