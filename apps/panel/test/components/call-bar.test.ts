import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import {
  activeCall,
  endedCall,
  groupCall,
  groupDirectory,
  outgoingCall,
  ringingForMe,
} from "./call-fixtures";
import { queryPlugin } from "./helpers";

import CallBar from "@/components/call/CallBar.vue";
import { formatCallDuration } from "@/lib/call-duration";
import {
  type CallMediaSignals,
  IDLE_CALL_SIGNALS,
  MicrophoneUnavailableError,
} from "@/lib/call-media";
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
const rooms = vi.hoisted(() => ({ directory: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/api/rooms.api", () => ({ roomsApi: rooms }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));
vi.mock("naive-ui", async (original) => ({
  ...(await original<object>()),
  useMessage: () => toast,
}));

const t = (key: string, params: Record<string, unknown> = {}) => i18n.global.t(key, params);
const connection = { token: "t" };
const startedAt = new Date("2026-05-01T10:00:00.000Z");

describe("CallBar", () => {
  const session = {
    setMuted: vi.fn(),
    setCamera: vi.fn(),
    setVisibleCameras: vi.fn(),
    disconnect: vi.fn(),
  };
  let wrapper: VueWrapper;
  let router: Router;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: startedAt });
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    i18n.global.locale.value = "en";
    api.live.mockResolvedValue({ calls: [] });
    rooms.directory.mockResolvedValue(groupDirectory("Project Team"));
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue(session);
    session.setMuted.mockResolvedValue(undefined);
    session.setCamera.mockResolvedValue(undefined);
    session.disconnect.mockResolvedValue(undefined);
    const empty = defineComponent({ render: () => null });
    router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", name: "dashboard", component: empty },
        { path: "/calls/:callId", name: "call", component: empty },
      ],
    });
    await router.push("/");
    mountWithDirectory();
  });

  afterEach(() => {
    wrapper.unmount();
    vi.useRealTimers();
  });

  function mountWithDirectory(): void {
    wrapper = mount(CallBar, { global: { plugins: [i18n, router, queryPlugin()] } });
  }

  /** The directory is read on mount, so a test that changes it needs a fresh one. */
  function remount(): void {
    wrapper.unmount();
    mountWithDirectory();
  }

  const bar = () => wrapper.find("section");
  const control = (action: string) => wrapper.find(`[data-action='${action}']`);
  const waitingRows = () => wrapper.findAll(".call-waiting");

  async function startOutgoing(): Promise<void> {
    api.start.mockResolvedValue({ call: outgoingCall("c1"), connection });
    await useCallStore().start("room-c1");
    await flushPromises();
  }

  async function holdActive(): Promise<void> {
    api.accept.mockResolvedValueOnce({
      call: activeCall("c1", "bora", startedAt.toISOString()),
      connection,
    });
    await useCallStore().accept("c1");
    await flushPromises();
  }

  it("offers no device menu or audio settings", async () => {
    await holdActive();

    expect(control("mute").exists()).toBe(true);
    expect(control("devices").exists()).toBe(false);
    expect(control("audio-settings").exists()).toBe(false);
  });

  it("is absent without a call held by this tab", async () => {
    useCallStore().apply(activeCall("elsewhere"));
    await flushPromises();

    expect(bar().exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("shows Calling and labelled controls in %s", async (locale) => {
    i18n.global.locale.value = locale;

    await startOutgoing();

    expect(bar().attributes("aria-label")).toBe(t("calls.bar"));
    expect(bar().text()).toContain("Bora");
    expect(wrapper.get("[role='status']").text()).toBe(t("calls.calling"));
    expect(bar().get(".call-identity-status").text()).toBe(t("calls.calling"));
    expect(control("mute").attributes("aria-label")).toBe(t("calls.mute"));
    expect(control("hang-up").attributes("aria-label")).toBe(t("calls.hangUp"));
  });

  it("keeps showing Calling however long the call rings", async () => {
    await startOutgoing();

    await vi.advanceTimersByTimeAsync(29_000);

    expect(wrapper.get("[role='status']").text()).toBe(t("calls.calling"));
  });

  it("counts the time since the call was answered, outside the live region", async () => {
    await holdActive();
    expect(wrapper.get(".call-identity-status").text()).toBe("0:00");

    await vi.advanceTimersByTimeAsync(65_000);

    expect(wrapper.get(".call-identity-status").text()).toBe("1:05");
    expect(wrapper.find("[role='status']").exists()).toBe(false);
  });

  it("toggles mute and says which way the next press goes", async () => {
    await holdActive();

    await control("mute").trigger("click");
    await flushPromises();

    expect(session.setMuted).toHaveBeenCalledWith(true);
    expect(control("mute").attributes("aria-pressed")).toBe("true");
    expect(control("mute").attributes("aria-label")).toBe(t("calls.unmute"));
  });

  it("hangs up and disappears", async () => {
    await holdActive();
    api.hangUp.mockResolvedValue(endedCall("c1", "COMPLETED"));

    await control("hang-up").trigger("click");
    await flushPromises();

    expect(api.hangUp).toHaveBeenCalledWith("c1");
    expect(bar().exists()).toBe(false);
  });

  it.each([
    ["DECLINED", "calls.declinedBy"],
    ["MISSED", "calls.noAnswer"],
    ["CANCELLED", "calls.ended"],
  ] as const)("tells the caller about a %s end, then clears itself", async (outcome, key) => {
    await startOutgoing();

    useCallStore().apply(endedCall("c1", outcome));
    await flushPromises();

    expect(bar().get("[role='status']").text()).toBe(t(key, { name: "Bora" }));
    expect(control("hang-up").exists()).toBe(false);

    await vi.advanceTimersByTimeAsync(6_000);
    expect(bar().exists()).toBe(false);
  });

  it("lets the notice be dismissed early", async () => {
    await startOutgoing();
    useCallStore().apply(endedCall("c1", "DECLINED"));
    await flushPromises();

    await control("dismiss").trigger("click");

    expect(bar().exists()).toBe(false);
  });

  describe("opening the call view", () => {
    const openButton = () => wrapper.find(".call-bar-open");

    async function visit(path: string): Promise<void> {
      await router.push(path);
      await flushPromises();
    }

    it.each(["en", "tr"] as const)(
      "returns from the bar to the call view in %s",
      async (locale) => {
        i18n.global.locale.value = locale;
        await holdActive();
        expect(openButton().attributes("aria-label")).toBe(t("calls.openCall", { name: "Bora" }));

        await openButton().trigger("click");
        await flushPromises();

        expect(router.currentRoute.value.fullPath).toBe("/calls/c1");
        expect(useCallStore().localCallId).toBe("c1");
        expect(session.disconnect).not.toHaveBeenCalled();
      },
    );

    it("keeps the live region outside the button", async () => {
      await startOutgoing();

      expect(openButton().find("[role='status']").exists()).toBe(false);
      expect(wrapper.findAll("[role='status']")).toHaveLength(1);
    });

    it("shows no held call on that call's view, on a narrow screen", async () => {
      await startOutgoing();

      await visit("/calls/c1");

      expect(bar().exists()).toBe(false);
      expect(wrapper.find("[role='status']").exists()).toBe(false);
    });

    it("keeps showing the held call on another call's view", async () => {
      await holdActive();

      await visit("/calls/other");

      expect(openButton().exists()).toBe(true);
    });

    it.each([false, true])(
      "shows only a waiting caller on the view (directory visible: %s)",
      async (directoryVisible) => {
        await wrapper.setProps({ directoryVisible });
        await holdActive();
        await visit("/calls/c1");

        useCallStore().apply(ringingForMe("c2", "cem"));
        await flushPromises();

        expect(waitingRows()).toHaveLength(1);
        expect(waitingRows()[0]!.text()).toContain(t("calls.endAndAccept"));
        expect(control("hang-up").exists()).toBe(false);
        expect(bar().text()).not.toContain("Bora");
        expect(bar().find(".n-divider").exists()).toBe(false);
      },
    );

    it("leaves the end notice to that call's view", async () => {
      await startOutgoing();
      await visit("/calls/c1");

      useCallStore().apply(endedCall("c1", "DECLINED"));
      await flushPromises();

      expect(bar().exists()).toBe(false);
    });

    it("shows the declined message when the user has left the view", async () => {
      await startOutgoing();
      await visit("/calls/c1");
      await visit("/");

      useCallStore().apply(endedCall("c1", "DECLINED"));
      await flushPromises();

      expect(bar().get("[role='status']").text()).toBe(t("calls.declinedBy", { name: "Bora" }));
    });
  });

  describe("beside an always-visible directory", () => {
    const announcer = () => wrapper.find(".call-bar-announcer");

    beforeEach(async () => {
      await wrapper.setProps({ directoryVisible: true });
    });

    it("does not repeat the held call the banner already shows", async () => {
      await holdActive();

      expect(bar().exists()).toBe(false);
      expect(announcer().exists()).toBe(false);
    });

    it("still announces a ringing call, without drawing a bar", async () => {
      await startOutgoing();

      expect(bar().exists()).toBe(false);
      expect(announcer().text()).toBe(t("calls.calling"));
      expect(announcer().attributes("role")).toBe("status");
    });

    it("floats with only the waiting caller", async () => {
      await holdActive();

      useCallStore().apply(ringingForMe("c2", "cem"));
      await flushPromises();

      expect(wrapper.find(".call-bar-anchor.floating").exists()).toBe(true);
      expect(waitingRows()).toHaveLength(1);
      expect(control("hang-up").exists()).toBe(false);
      expect(bar().text()).not.toContain("Bora");
    });

    it("floats with the end notice", async () => {
      await startOutgoing();

      useCallStore().apply(endedCall("c1", "DECLINED"));
      await flushPromises();

      expect(wrapper.find(".call-bar-anchor.floating").exists()).toBe(true);
      expect(bar().get("[role='status']").text()).toBe(t("calls.declinedBy", { name: "Bora" }));
      expect(announcer().exists()).toBe(false);
    });

    it("takes over the held call when the directory moves into a drawer", async () => {
      await holdActive();

      await wrapper.setProps({ directoryVisible: false });

      expect(bar().text()).toContain("Bora");
      expect(control("hang-up").exists()).toBe(true);
      expect(wrapper.find(".call-bar-anchor.floating").exists()).toBe(false);
    });
  });

  it("shows the muted state in words", async () => {
    await holdActive();

    await control("mute").trigger("click");
    await flushPromises();

    expect(wrapper.get(".call-identity-muted").text()).toBe(t("calls.mutedBadge"));
  });

  describe("group calls", () => {
    const team = (rest: Parameters<typeof groupCall>[1] = {}) =>
      groupCall(
        [
          ["me", "JOINED"],
          ["bora", "JOINED"],
          ["cem", "RINGING"],
        ],
        rest,
      );

    async function holdGroup(call = team()): Promise<void> {
      api.accept.mockResolvedValueOnce({ call, connection });
      await useCallStore().accept("g");
      await flushPromises();
    }

    it.each(["Project Team", "Bora, Cem"])("heads the bar with %s", async (name) => {
      rooms.directory.mockResolvedValue(groupDirectory(name));
      remount();

      await holdGroup();

      expect(wrapper.get(".call-identity-name").text()).toBe(name);
      expect(wrapper.get(".call-bar-open").attributes("aria-label")).toBe(
        t("calls.openCall", { name }),
      );
      expect(bar().find(".call-group-face").exists()).toBe(true);
      expect(bar().find(".person-avatar").exists()).toBe(false);
    });

    it("names it Group until the directory answers", async () => {
      rooms.directory.mockReturnValue(new Promise(() => undefined));
      remount();

      await holdGroup();

      expect(wrapper.get(".call-identity-name").text()).toBe(t("calls.group"));
    });

    it("names a waiting group call by the group", async () => {
      await holdActive();

      useCallStore().apply(
        groupCall([
          ["cem", "JOINED"],
          ["me", "RINGING"],
        ]),
      );
      await flushPromises();

      expect(waitingRows()[0]!.text()).toContain(t("calls.waiting", { name: "Project Team" }));
      expect(waitingRows()[0]!.find(".call-group-face").exists()).toBe(true);
    });

    it.each([
      ["MISSED", "calls.nobodyAnswered"],
      ["DECLINED", "calls.everyoneDeclined"],
      ["CANCELLED", "calls.ended"],
    ] as const)(
      "tells the caller about a %s end without naming one person",
      async (outcome, key) => {
        await holdGroup(team({ status: "RINGING" }));

        useCallStore().apply(team({ status: "ENDED", outcome }));
        await flushPromises();

        expect(bar().get(".call-bar-ended-name").text()).toBe("Project Team");
        expect(bar().get("[role='status']").text()).toBe(t(key));
      },
    );

    it("tells anyone but the caller only that the call ended", async () => {
      const states: [string, "JOINED" | "RINGING"][] = [
        ["bora", "JOINED"],
        ["me", "JOINED"],
      ];
      await holdGroup(groupCall(states));

      useCallStore().apply(groupCall(states, { status: "ENDED", outcome: "MISSED" }));
      await flushPromises();

      expect(bar().get("[role='status']").text()).toBe(t("calls.ended"));
    });
  });

  describe("call waiting", () => {
    async function ringDuringCall(): Promise<void> {
      await holdActive();
      useCallStore().apply(ringingForMe("c2", "cem"));
      await flushPromises();
    }

    const press = async (action: "accept" | "decline") => {
      await waitingRows()[0]!.get(`[data-action='${action}']`).trigger("click");
      await flushPromises();
    };

    it("shows the second caller inside the bar", async () => {
      await ringDuringCall();

      expect(waitingRows()).toHaveLength(1);
      expect(waitingRows()[0]!.text()).toContain(t("calls.waiting", { name: "Cem" }));
      expect(waitingRows()[0]!.text()).toContain(t("calls.endAndAccept"));
      expect(bar().text()).toContain("Bora");
    });

    it("shows one row for each further caller", async () => {
      await ringDuringCall();

      useCallStore().apply(ringingForMe("c3", "dan"));
      await flushPromises();

      expect(waitingRows()).toHaveLength(2);
    });

    it("switches with End & accept, sending endActive", async () => {
      await ringDuringCall();
      api.accept.mockImplementation(() => {
        useCallStore().apply(endedCall("c1", "COMPLETED"));
        return Promise.resolve({ call: activeCall("c2", "cem"), connection });
      });

      await press("accept");

      expect(api.accept).toHaveBeenLastCalledWith("c2", { endActive: true });
      expect(waitingRows()).toHaveLength(0);
      expect(bar().text()).toContain("Cem");
      expect(bar().text()).not.toContain(t("calls.ended"));
    });

    it("declines the second call and keeps the first", async () => {
      await ringDuringCall();
      api.decline.mockResolvedValue(endedCall("c2", "DECLINED", "cem"));

      await press("decline");

      expect(api.decline).toHaveBeenCalledWith("c2");
      expect(waitingRows()).toHaveLength(0);
      expect(useCallStore().current?.id).toBe("c1");
    });

    it("keeps both calls when the microphone is denied", async () => {
      await ringDuringCall();
      media.requestMicrophone.mockRejectedValue(new MicrophoneUnavailableError());
      api.live.mockResolvedValue({
        calls: [activeCall("c1"), ringingForMe("c2", "cem")],
      });
      api.accept.mockClear();

      await press("accept");

      expect(api.accept).not.toHaveBeenCalled();
      expect(toast.error).toHaveBeenCalledWith(t("calls.micUnavailable"));
      expect(waitingRows()).toHaveLength(1);
      expect(useCallStore().current?.id).toBe("c1");
    });
  });

  describe("camera control", () => {
    const camera = () => wrapper.find("[data-action='camera']");
    // happy-dom only accepts its own MediaStream as a source.
    const cameraOf = (id: string) => new Map([[id, new MediaStream()]]);

    async function signal(change: Partial<CallMediaSignals>): Promise<void> {
      const report = media.connectCallMedia.mock.lastCall![3] as (next: CallMediaSignals) => void;
      report({ ...IDLE_CALL_SIGNALS, ...change });
      await flushPromises();
    }

    const ownCamera = () => signal({ localCamera: true, cameras: cameraOf("me") });

    it.each(["en", "tr"] as const)(
      "offers to turn my camera off while it is on, in %s",
      async (locale) => {
        i18n.global.locale.value = locale;
        await holdActive();

        await ownCamera();

        expect(camera().attributes("aria-label")).toBe(t("calls.camera.turnOff"));
        expect(wrapper.find("video").exists()).toBe(false);
      },
    );

    it("is absent while my camera is off", async () => {
      await holdActive();

      expect(camera().exists()).toBe(false);
    });

    it("turns the camera off and goes away", async () => {
      await holdActive();
      await ownCamera();

      await camera().trigger("click");
      await flushPromises();
      expect(session.setCamera).toHaveBeenCalledExactlyOnceWith(false);

      await signal({});
      expect(camera().exists()).toBe(false);
    });

    it("shows nothing and stays on the page when the peer turns a camera on", async () => {
      await holdActive();
      const before = wrapper.html();

      await signal({ cameras: cameraOf("bora") });

      expect(wrapper.html()).toBe(before);
      expect(wrapper.find(".call-bar-open").exists()).toBe(true);
      expect(router.currentRoute.value.fullPath).toBe("/");
    });

    it("shows nothing for a call held elsewhere", async () => {
      useCallStore().apply(activeCall("elsewhere"));
      await flushPromises();

      expect(camera().exists()).toBe(false);
    });
  });

  describe("screen share indicator", () => {
    const peerScreen = () => ({ userId: "bora", stream: {} as MediaStream });
    const indicator = () => wrapper.find(".call-identity-sharing");

    async function signal(change: Partial<CallMediaSignals>): Promise<void> {
      const report = media.connectCallMedia.mock.lastCall![3] as (next: CallMediaSignals) => void;
      report({ ...IDLE_CALL_SIGNALS, ...change });
      await flushPromises();
    }

    it.each(["en", "tr"] as const)(
      "names the sharer on the way to the call in %s",
      async (locale) => {
        i18n.global.locale.value = locale;
        await holdActive();

        await signal({ remoteScreen: peerScreen() });

        expect(indicator().attributes("aria-label")).toBe(
          t("calls.screen.peerSharing", { name: "Bora" }),
        );
        expect(wrapper.get(".call-bar-open").attributes("aria-describedby")).toBe(
          indicator().attributes("id"),
        );
      },
    );

    it("names the sharer of a group call, not the group", async () => {
      api.accept.mockResolvedValueOnce({
        call: groupCall([
          ["me", "JOINED"],
          ["bora", "JOINED"],
          ["cem", "JOINED"],
        ]),
        connection,
      });
      await useCallStore().accept("g");
      await flushPromises();

      await signal({ remoteScreen: { userId: "cem", stream: {} as MediaStream } });

      expect(indicator().attributes("aria-label")).toBe(
        t("calls.screen.peerSharing", { name: "Cem" }),
      );
    });

    it("goes away when the peer stops", async () => {
      await holdActive();
      await signal({ remoteScreen: peerScreen() });

      await signal({});

      expect(indicator().exists()).toBe(false);
      expect(wrapper.get(".call-bar-open").attributes("aria-describedby")).toBeUndefined();
    });

    const ownMark = () => wrapper.find(".call-identity-own-share");
    const description = () => wrapper.get(".call-bar-open").attributes("aria-describedby");

    it.each(["en", "tr"] as const)("tells me in words that I am sharing in %s", async (locale) => {
      i18n.global.locale.value = locale;
      await holdActive();

      await signal({ localSharing: true });

      expect(ownMark().text()).toBe(t("calls.screen.sharingBadge"));
      expect(ownMark().attributes("aria-label")).toBe(t("calls.screen.sharing"));
      expect(description()).toBe(ownMark().attributes("id"));
      expect(indicator().exists()).toBe(false);
    });

    it("keeps my mark apart from the peer's when both share", async () => {
      await holdActive();

      await signal({ localSharing: true, remoteScreen: peerScreen() });

      expect(description()).toBe(`${ownMark().attributes("id")} ${indicator().attributes("id")}`);
      expect(ownMark().attributes("id")).not.toBe(indicator().attributes("id"));
    });

    it("drops my mark when my share stops", async () => {
      await holdActive();
      await signal({ localSharing: true });

      await signal({});

      expect(ownMark().exists()).toBe(false);
      expect(description()).toBeUndefined();
    });

    it("stays on the page, shows no screen and offers no Share", async () => {
      await holdActive();

      await signal({ remoteScreen: peerScreen() });

      expect(router.currentRoute.value.fullPath).toBe("/");
      expect(wrapper.find("video").exists()).toBe(false);
      expect(wrapper.find("[data-action='share']").exists()).toBe(false);
    });

    it("shows nothing for a call held elsewhere", async () => {
      useCallStore().apply(activeCall("elsewhere"));
      await flushPromises();

      expect(bar().exists()).toBe(false);
      expect(indicator().exists()).toBe(false);
    });
  });
});

describe("formatCallDuration", () => {
  it.each([
    [-5_000, "0:00"],
    [999, "0:00"],
    [252_000, "4:12"],
    [3_600_000, "1:00:00"],
    [3_725_000, "1:02:05"],
  ])("formats %i ms as %s", (milliseconds, text) => {
    expect(formatCallDuration(milliseconds)).toBe(text);
  });
});
