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

const t = (key: string) => i18n.global.t(key);

describe("call audio settings", () => {
  const session = {
    setMuted: vi.fn(),
    switchDevice: vi.fn(),
    setAudioProcessing: vi.fn(),
    readInputLevel: vi.fn(),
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
    session.setAudioProcessing.mockResolvedValue(undefined);
    session.readInputLevel.mockReturnValue(40);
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
    vi.useRealTimers();
    vi.restoreAllMocks();
    useCallStore().reset();
    wrapper.unmount();
    document.body.innerHTML = "";
  });

  async function signal(change: Partial<CallMediaSignals>): Promise<void> {
    const report = media.connectCallMedia.mock.lastCall![3] as (next: CallMediaSignals) => void;
    report({ ...IDLE_CALL_SIGNALS, processing: "active", ...change });
    await flushPromises();
  }

  async function open(): Promise<void> {
    await wrapper.get("[data-action='audio-settings']").trigger("click");
    await flushPromises();
  }

  function setting(name: string) {
    return wrapper.get(`[data-setting='${name}']`);
  }

  function shown(name: string): boolean {
    return wrapper.find(`[data-setting='${name}']`).exists();
  }

  function isOn(name: string): boolean {
    return setting(name).attributes("aria-checked") === "true";
  }

  function isDisabled(name: string): boolean {
    // Switches and inputs, the only targets, both carry `disabled`.
    const { disabled } = setting(name).element as HTMLButtonElement;
    return disabled || setting(name).attributes("aria-disabled") === "true";
  }

  function handle(): HTMLInputElement {
    // The selector only matches the range input.
    return setting("gate-level").element as HTMLInputElement;
  }

  async function slideTo(value: number): Promise<void> {
    handle().value = String(value);
    await setting("gate-level").trigger("input");
  }

  function panel() {
    return wrapper.find("[role='dialog']");
  }

  async function chooseManual(): Promise<void> {
    await useCallStore().updateAudioSettings({ noiseGate: true, gateMode: "manual" });
    await flushPromises();
    session.setAudioProcessing.mockClear();
  }

  it("names the control and shows the defaults", async () => {
    await signal({});
    const trigger = wrapper.get("[data-action='audio-settings']");

    await open();

    expect(trigger.attributes("aria-label")).toBe(t("calls.audio.label"));
    expect(isOn("noise-suppression")).toBe(true);
    expect(isOn("noise-gate")).toBe(false);
    expect(isDisabled("noise-gate")).toBe(false);
    expect(shown("gate-mode")).toBe(false);
    expect(shown("gate-level")).toBe(false);
    expect(document.body.textContent).not.toMatch(/\bdB\b/);
  });

  it("disables the gate while suppression is off and restores it afterwards", async () => {
    await signal({});
    await useCallStore().updateAudioSettings({ noiseGate: true });
    await open();

    await setting("noise-suppression").trigger("click");
    await flushPromises();

    expect(session.setAudioProcessing).toHaveBeenLastCalledWith(
      expect.objectContaining({ noiseSuppression: false, noiseGate: true }),
    );
    expect(isDisabled("noise-gate")).toBe(true);
    expect(isOn("noise-gate")).toBe(true);
    expect(shown("gate-mode")).toBe(false);

    await setting("noise-suppression").trigger("click");
    await flushPromises();

    expect(isDisabled("noise-gate")).toBe(false);
    expect(isOn("noise-gate")).toBe(true);
    expect(shown("gate-mode")).toBe(true);
  });

  it("shows the sensitivity choice with the gate and the bar only in Manual", async () => {
    await signal({});
    await open();

    await setting("noise-gate").trigger("click");
    await flushPromises();

    expect(shown("gate-mode")).toBe(true);
    expect(shown("gate-level")).toBe(false);
    expect(panel().text()).not.toContain(t("calls.audio.manualHint"));

    await wrapper.get("input[type='radio'][value='manual']").setValue();
    await flushPromises();

    expect(session.setAudioProcessing).toHaveBeenLastCalledWith(
      expect.objectContaining({ gateMode: "manual" }),
    );
    expect(handle().value).toBe("50");
    expect(panel().text()).toContain(t("calls.audio.manualHint"));
  });

  it("applies a dragged threshold once, when the drag ends", async () => {
    await signal({});
    await open();
    await chooseManual();

    await setting("gate-level").trigger("pointerdown");
    await slideTo(60);
    await slideTo(70);
    await flushPromises();
    expect(session.setAudioProcessing).not.toHaveBeenCalled();
    expect(handle().value).toBe("70");

    await setting("gate-level").trigger("pointerup");
    await flushPromises();

    expect(session.setAudioProcessing).toHaveBeenCalledTimes(1);
    expect(session.setAudioProcessing).toHaveBeenCalledWith(
      expect.objectContaining({ gateMode: "manual", gateLevel: 70 }),
    );
  });

  it("applies keyboard steps once they pause", async () => {
    await signal({});
    await open();
    await chooseManual();
    vi.useFakeTimers();

    await slideTo(51);
    await slideTo(52);
    vi.advanceTimersByTime(249);
    expect(session.setAudioProcessing).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    await flushPromises();

    expect(session.setAudioProcessing).toHaveBeenCalledTimes(1);
    expect(session.setAudioProcessing).toHaveBeenCalledWith(
      expect.objectContaining({ gateLevel: 52 }),
    );
  });

  it("applies a step still pending when the panel closes", async () => {
    await signal({});
    await open();
    await chooseManual();
    await slideTo(64);

    await wrapper.get("[data-action='audio-settings']").trigger("click");
    await flushPromises();

    expect(session.setAudioProcessing).toHaveBeenCalledWith(
      expect.objectContaining({ gateLevel: 64 }),
    );
  });

  it("says when noise suppression is not supported and disables every control", async () => {
    await signal({ processing: "unavailable" });

    await open();

    expect(panel().text()).toContain(t("calls.audio.unsupported"));
    expect(isDisabled("noise-suppression")).toBe(true);
    expect(isDisabled("noise-gate")).toBe(true);
    expect(shown("gate-mode")).toBe(false);
    expect(shown("gate-level")).toBe(false);
  });

  it("holds the controls while a change applies", async () => {
    await signal({});
    let applied: () => void = () => undefined;
    session.setAudioProcessing.mockReturnValue(
      new Promise<void>((resolve) => {
        applied = resolve;
      }),
    );
    await open();

    await setting("noise-suppression").trigger("click");
    await flushPromises();
    expect(isDisabled("noise-suppression")).toBe(true);
    await setting("noise-suppression").trigger("click");
    expect(session.setAudioProcessing).toHaveBeenCalledTimes(1);

    applied();
    await flushPromises();
    expect(isDisabled("noise-suppression")).toBe(false);
  });

  it("shows a microphone that does not reopen as an error", async () => {
    await signal({});
    session.setAudioProcessing.mockRejectedValue(new AudioDeviceError("audioinput"));
    await open();

    await setting("noise-suppression").trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith(t("calls.devices.microphoneFailed"));
    expect(isOn("noise-suppression")).toBe(true);
  });

  function fill() {
    return wrapper.get(".call-gate-fill");
  }

  it("shows the level as soon as it is read", async () => {
    await signal({});
    await open();

    await chooseManual();

    expect(fill().attributes("width")).toBe("40%");
  });

  it.each([
    ["under the threshold is cut", 40, "blocked"],
    ["over the threshold passes", 60, "passing"],
  ])("shows that a level %s", async (_case, level, state) => {
    session.readInputLevel.mockReturnValue(level);
    await signal({});
    await open();

    await chooseManual();

    expect(fill().classes()).toContain(`call-gate-fill--${state}`);
  });

  it("reads the level only while the bar is shown", async () => {
    await signal({});
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    await open();
    expect(session.readInputLevel).not.toHaveBeenCalled();

    await chooseManual();
    expect(session.readInputLevel).toHaveBeenCalled();

    await wrapper.get("[data-action='audio-settings']").trigger("click");
    await flushPromises();

    expect(cancel).toHaveBeenCalled();
    expect(panel().exists()).toBe(false);
  });

  it("closes on a press outside and stays on a press inside", async () => {
    await signal({});
    await open();

    await setting("noise-suppression").trigger("pointerdown");
    expect(panel().exists()).toBe(true);

    await new DOMWrapper(document.body).trigger("pointerdown");
    expect(panel().exists()).toBe(false);
  });

  it("closes on Escape and returns focus to its control", async () => {
    await signal({});
    await open();
    const trigger = wrapper.get("[data-action='audio-settings']");
    expect(trigger.attributes("aria-expanded")).toBe("true");

    await new DOMWrapper(document.body).trigger("keydown", { key: "Escape" });

    expect(panel().exists()).toBe(false);
    expect(trigger.attributes("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger.element);
  });

  it("is in Turkish for a Turkish locale", async () => {
    i18n.global.locale.value = "tr";
    await signal({ processing: "unavailable" });

    await open();

    expect(wrapper.get("[data-action='audio-settings']").attributes("aria-label")).toBe(
      "Ses ayarları",
    );
    expect(panel().text()).toContain("Gürültü engelleme bu tarayıcıda desteklenmiyor.");
  });
});
