import { type CallParticipantState, type CallRoomKind, type CallView } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { activeCall, groupCall, ringingForMe } from "./call-fixtures";

import RoomCallButton from "@/components/call/RoomCallButton.vue";
import { MicrophoneUnavailableError } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import "@/plugins/query";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({ live: vi.fn(), start: vi.fn(), join: vi.fn() }));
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
    media.connectCallMedia.mockResolvedValue({
      setMuted: vi.fn(),
      setVisibleCameras: vi.fn(),
      disconnect: vi.fn(),
    });
  });

  async function render(roomId = "room-c1", roomKind: CallRoomKind = "PRIVATE") {
    const wrapper = mount(RoomCallButton, {
      props: { roomId, roomKind },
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

  describe("in a group", () => {
    const others: [string, CallParticipantState][] = [
      ["ada", "JOINED"],
      ["bora", "JOINED"],
    ];
    const renderGroup = () => render("room-g", "GROUP");

    it("starts a call while the group has none", async () => {
      api.start.mockResolvedValue({ call: groupCall(others), connection: { token: "t" } });
      const wrapper = await renderGroup();
      const button = wrapper.get("button");
      expect(button.attributes("aria-label")).toBe(t("calls.start"));

      await button.trigger("click");
      await flushPromises();

      expect(api.start).toHaveBeenCalledWith("room-g");
      expect(api.join).not.toHaveBeenCalled();
    });

    it.each<[string, [string, CallParticipantState][]]>([
      ["was never rung", others],
      ["is still ringing", [...others, ["me", "RINGING"]]],
      ["left", [...others, ["me", "LEFT"]]],
      ["declined", [...others, ["me", "DECLINED"]]],
    ])("offers Join when the user %s", async (_label, states) => {
      useCallStore().apply(groupCall(states));

      const button = (await renderGroup()).get("button");

      expect(button.text()).toBe(t("calls.join"));
      expect(button.attributes("aria-label")).toBe(t("calls.joinCall"));
      expect(button.attributes("disabled")).toBeUndefined();
    });

    it.each(["en", "tr"] as const)("names Join in %s", async (locale) => {
      i18n.global.locale.value = locale;
      useCallStore().apply(groupCall(others));

      const button = (await renderGroup()).get("button");

      expect(button.text()).toBe(t("calls.join"));
      expect(button.attributes("aria-label")).toBe(t("calls.joinCall"));
    });

    it("asks for the microphone before joining", async () => {
      const order: string[] = [];
      media.requestMicrophone.mockImplementation(() => {
        order.push("microphone");
        return Promise.resolve({ release: vi.fn() });
      });
      api.join.mockImplementation(() => {
        order.push("join");
        return Promise.resolve({
          call: groupCall([...others, ["me", "JOINED"]]),
          connection: { token: "t" },
        });
      });
      useCallStore().apply(groupCall(others));
      const wrapper = await renderGroup();

      await wrapper.get("button").trigger("click");
      await flushPromises();

      expect(order).toEqual(["microphone", "join"]);
      expect(api.join).toHaveBeenCalledWith("g", {});
      expect(api.start).not.toHaveBeenCalled();
      expect(useCallStore().localCallId).toBe("g");
    });

    it("joins only once when clicked twice", async () => {
      api.join.mockReturnValue(new Promise(() => undefined));
      useCallStore().apply(groupCall(others));
      const wrapper = await renderGroup();

      await wrapper.get("button").trigger("click");
      await wrapper.get("button").trigger("click");
      await flushPromises();

      expect(api.join).toHaveBeenCalledTimes(1);
      expect(wrapper.get("button").attributes("disabled")).toBeDefined();
    });

    it("disables Join while the user is on another call", async () => {
      useCallStore().apply(groupCall(others));
      useCallStore().apply(activeCall("other"));

      const button = (await renderGroup()).get("button");

      expect(button.text()).toBe(t("calls.join"));
      expect(button.attributes("disabled")).toBeDefined();
    });

    it("offers no Join for a call the user is already in", async () => {
      useCallStore().apply(groupCall([...others, ["me", "JOINED"]]));

      const button = (await renderGroup()).get("button");

      expect(button.attributes("aria-label")).toBe(t("calls.start"));
      expect(button.attributes("disabled")).toBeDefined();
    });

    it("explains why a join failed", async () => {
      api.join.mockRejectedValue(apiError("CALL_ENDED"));
      useCallStore().apply(groupCall(others));
      const wrapper = await renderGroup();

      await wrapper.get("button").trigger("click");
      await flushPromises();

      expect(toast.error).toHaveBeenCalledWith(t("errors.CALL_ENDED"));
      expect(wrapper.get("button").attributes("aria-label")).toBe(t("calls.start"));
    });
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
