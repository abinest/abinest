import { type CallView } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activeCall, ringingForMe } from "./call-fixtures";

import RoomCallButton from "@/components/call/RoomCallButton.vue";
import { MicrophoneUnavailableError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import "@/plugins/query";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({ live: vi.fn(), start: vi.fn() }));
const publicApi = vi.hoisted(() => ({ read: vi.fn() }));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/api/public-settings.api", () => ({ publicSettingsApi: publicApi }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const t = (key: string) => i18n.global.t(key);
const publicSettings = (callsEnabled: boolean) => ({ appName: "abinest", callsEnabled });

function apiError(code: string, status = 409): AxiosError {
  return new AxiosError("failed", undefined, undefined, undefined, {
    status,
    data: { type: "t", title: "t", status, code, traceId: "x" },
  } as AxiosResponse);
}

describe("RoomCallButton", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    i18n.global.locale.value = "en";
    publicApi.read.mockResolvedValue(publicSettings(true));
    api.live.mockResolvedValue({ calls: [] });
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue({ setMuted: vi.fn(), disconnect: vi.fn() });
  });

  async function render(roomId = "room-c1") {
    const wrapper = mount(RoomCallButton, {
      props: { roomId },
      global: { plugins: [i18n, [VueQueryPlugin, { queryClient: new QueryClient() }]] as never },
    });
    await flushPromises();
    return wrapper;
  }

  it("is absent when calls are disabled", async () => {
    publicApi.read.mockResolvedValue(publicSettings(false));

    expect((await render()).find("button").exists()).toBe(false);
  });

  it("is absent while the config cannot be read", async () => {
    publicApi.read.mockRejectedValue(new Error("offline"));

    expect((await render()).find("button").exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("has a %s accessible name", async (locale) => {
    i18n.global.locale.value = locale;

    const button = (await render()).get("button");

    expect(button.attributes("aria-label")).toBe(t("calls.start"));
    expect(button.attributes("disabled")).toBeUndefined();
  });

  it.each<[string, CallView]>([
    ["the room has a ringing call", ringingForMe("c1")],
    ["the user is on a call elsewhere", activeCall("other")],
  ])("is disabled while %s", async (_label, call) => {
    useCallStore().apply(call);

    expect((await render()).get("button").attributes("disabled")).toBeDefined();
  });

  it("asks for the microphone before starting the call", async () => {
    const order: string[] = [];
    media.requestMicrophone.mockImplementation(() => {
      order.push("microphone");
      return Promise.resolve({ release: vi.fn() });
    });
    api.start.mockImplementation(() => {
      order.push("start");
      return Promise.resolve({ call: activeCall("c1"), connection: { token: "t" } });
    });
    const wrapper = await render();

    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(order).toEqual(["microphone", "start"]);
    expect(api.start).toHaveBeenCalledWith("room-c1");
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("starts nothing and explains why when the microphone is denied", async () => {
    media.requestMicrophone.mockRejectedValue(new MicrophoneUnavailableError());
    const wrapper = await render();

    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(api.start).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(t("calls.micUnavailable"));
  });

  it("starts only once when clicked twice", async () => {
    api.start.mockReturnValue(new Promise(() => undefined));
    const wrapper = await render();

    await wrapper.get("button").trigger("click");
    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(media.requestMicrophone).toHaveBeenCalledTimes(1);
    expect(api.start).toHaveBeenCalledTimes(1);
  });

  it("explains CALLS_DISABLED and removes the stale control", async () => {
    api.start.mockRejectedValue(apiError("CALLS_DISABLED"));
    const wrapper = await render();
    publicApi.read.mockResolvedValue(publicSettings(false));

    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith(t("errors.CALLS_DISABLED"));
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it.each(["focus", "visibilitychange"])("reads the config again on %s", async (event) => {
    const wrapper = await render();
    publicApi.read.mockResolvedValue(publicSettings(false));

    window.dispatchEvent(new Event(event));

    await vi.waitFor(() => expect(wrapper.find("button").exists()).toBe(false));
  });

  it("shows the existing call after CALL_IN_PROGRESS", async () => {
    api.start.mockRejectedValue(apiError("CALL_IN_PROGRESS"));
    api.live.mockResolvedValue({ calls: [ringingForMe("c1")] });
    const wrapper = await render();

    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith(t("errors.CALL_IN_PROGRESS"));
    expect(useCallStore().incoming?.id).toBe("c1");
    expect(wrapper.get("button").attributes("disabled")).toBeDefined();
  });
});
