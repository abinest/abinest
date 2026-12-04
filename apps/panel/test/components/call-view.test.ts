import { type CallParticipantState } from "@abinest/contracts";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { AxiosError, type AxiosResponse } from "axios";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import {
  createMemoryHistory,
  createRouter,
  createWebHistory,
  type Router,
  type RouterHistory,
  RouterView,
} from "vue-router";

import {
  activeCall,
  endedCall,
  groupCall,
  groupDirectory,
  outgoingCall,
  ringingForMe,
} from "./call-fixtures";
import { queryPlugin } from "./helpers";

import CallScreenStage from "@/components/call/CallScreenStage.vue";
import CallTile from "@/components/call/CallTile.vue";
import {
  CameraError,
  type CallMediaSignals,
  IDLE_CALL_SIGNALS,
  MicrophoneUnavailableError,
  ScreenShareError,
} from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";
import CallView from "@/views/calls/CallView.vue";

const api = vi.hoisted(() => ({
  live: vi.fn(),
  start: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  hangUp: vi.fn(),
  join: vi.fn(),
}));
const media = vi.hoisted(() => ({
  requestMicrophone: vi.fn(),
  connectCallMedia: vi.fn(),
  supportsScreenShare: vi.fn(),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
const rooms = vi.hoisted(() => ({ directory: vi.fn() }));
// happy-dom lays nothing out, so each test says how large the tiles' box is; zero is unmeasured.
const box = vi.hoisted(() => ({ width: 0, height: 0 }));

vi.mock("@vueuse/core", async (original) => {
  const { ref } = await import("vue");
  return {
    ...(await original<object>()),
    useElementSize: () => ({ width: ref(box.width), height: ref(box.height) }),
  };
});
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

function apiError(code: string): AxiosError {
  return new AxiosError("failed", undefined, undefined, undefined, {
    status: 409,
    data: { type: "t", title: "t", status: 409, code, traceId: "x" },
  } as AxiosResponse);
}

function testRouter(history: RouterHistory): Router {
  const page = { render: () => h("div") };
  return createRouter({
    history,
    routes: [
      { path: "/", name: "dashboard", component: page },
      { path: "/projects", name: "projects", component: page },
      { path: "/rooms/:roomId", name: "rooms", component: page },
      { path: "/calls/:callId", name: "call", component: CallView },
    ],
  });
}

describe("CallView", () => {
  const session = {
    setMuted: vi.fn(),
    startScreenShare: vi.fn(),
    stopScreenShare: vi.fn(),
    setCamera: vi.fn(),
    setVisibleCameras: vi.fn(),
    disconnect: vi.fn(),
  };
  let router: Router;
  let wrapper: VueWrapper | undefined;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.useFakeTimers({ now: startedAt });
    box.width = 0;
    box.height = 0;
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    i18n.global.locale.value = "en";
    api.live.mockResolvedValue({ calls: [] });
    rooms.directory.mockResolvedValue(groupDirectory("Project Team"));
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue(session);
    media.supportsScreenShare.mockReturnValue(true);
    session.startScreenShare.mockResolvedValue(undefined);
    session.stopScreenShare.mockResolvedValue(undefined);
    session.setCamera.mockResolvedValue(undefined);
    session.setMuted.mockResolvedValue(undefined);
    session.disconnect.mockResolvedValue(undefined);
    router = testRouter(createMemoryHistory());
    await router.push("/");
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
  });

  async function open(callId = "c1"): Promise<VueWrapper> {
    await router.push(`/calls/${callId}`);
    wrapper = mount(defineComponent({ render: () => h(RouterView) }), {
      global: { plugins: [i18n, router, queryPlugin()] },
    });
    await flushPromises();
    return wrapper;
  }

  async function synced(): Promise<void> {
    await useCallStore().sync();
  }

  async function startOutgoing(): Promise<void> {
    api.start.mockResolvedValue({ call: outgoingCall("c1"), connection });
    await useCallStore().start("room-c1");
  }

  async function holdActive(): Promise<void> {
    api.accept.mockResolvedValueOnce({
      call: activeCall("c1", "bora", startedAt.toISOString()),
      connection,
    });
    await useCallStore().accept("c1");
  }

  async function signal(change: Partial<CallMediaSignals>): Promise<void> {
    const report = media.connectCallMedia.mock.lastCall![3] as (next: CallMediaSignals) => void;
    report({ ...IDLE_CALL_SIGNALS, ...change });
    await flushPromises();
  }

  const control = (action: string) => wrapper!.find(`[data-action='${action}']`);
  const tiles = () => wrapper!.findAllComponents(CallTile);
  const tileOf = (id: string) => tiles().find((tile) => tile.props("participant").user.id === id)!;
  const status = () => wrapper!.get(".call-view-status").text();
  const shownRoute = () => router.currentRoute.value.name;

  describe("outgoing", () => {
    it.each(["en", "tr"] as const)("shows Calling and a Cancel control in %s", async (locale) => {
      i18n.global.locale.value = locale;
      await startOutgoing();

      await open();

      expect(wrapper!.get("h1").text()).toBe("Bora");
      expect(status()).toBe(t("calls.calling"));
      expect(control("mute").exists()).toBe(true);
      expect(control("hang-up").attributes("aria-label")).toBe(t("calls.cancel"));
    });

    it("shows my tile first and marks the callee as ringing", async () => {
      await startOutgoing();

      await open();

      expect(tiles().map((tile) => tile.props("participant").user.id)).toEqual(["me", "bora"]);
      expect(tileOf("me").props()).toMatchObject({ self: true, ringing: false });
      expect(tileOf("bora").props()).toMatchObject({ self: false, ringing: true });
    });

    it("cancels into the ended state without showing it as held elsewhere", async () => {
      await startOutgoing();
      await open();
      let answer: (value: unknown) => void = () => undefined;
      api.hangUp.mockReturnValue(new Promise((resolve) => (answer = resolve)));

      await control("hang-up").trigger("click");
      await flushPromises();
      expect(wrapper!.text()).not.toContain(t("calls.elsewhere"));

      answer(endedCall("c1", "CANCELLED"));
      await flushPromises();

      expect(api.hangUp).toHaveBeenCalledWith("c1");
      expect(status()).toBe(t("calls.ended"));
      expect(shownRoute()).toBe("call");
    });
  });

  describe("live", () => {
    it("shows the elapsed time and labelled controls", async () => {
      await holdActive();
      await open();

      await vi.advanceTimersByTimeAsync(65_000);

      expect(status()).toBe("1:05");
      expect(control("mute").attributes("aria-label")).toBe(t("calls.mute"));
      expect(control("hang-up").attributes("aria-label")).toBe(t("calls.hangUp"));
    });

    it("shows my own mute on my tile", async () => {
      await holdActive();
      await open();

      await control("mute").trigger("click");
      await flushPromises();

      expect(session.setMuted).toHaveBeenCalledWith(true);
      expect(tileOf("me").props("muted")).toBe(true);
      expect(tileOf("bora").props("muted")).toBe(false);
      expect(control("mute").attributes("aria-pressed")).toBe("true");
    });

    it("shows who is speaking and clears it", async () => {
      await holdActive();
      await open();

      await signal({ speaking: new Set(["bora"]) });
      expect(tileOf("bora").props("speaking")).toBe(true);
      expect(tileOf("me").props("speaking")).toBe(false);

      await signal({});
      expect(tileOf("bora").props("speaking")).toBe(false);
    });

    it("shows the other participant as muted", async () => {
      await holdActive();
      await open();

      await signal({ remoteMuted: new Set(["bora"]) });

      expect(tileOf("bora").find("[role='img']").attributes("aria-label")).toBe(
        t("calls.peerMuted", { name: "Bora" }),
      );
    });

    it("labels this tab's connection quality", async () => {
      await holdActive();
      await open();

      await signal({ quality: "poor" });

      expect(wrapper!.text()).toContain(t("calls.quality.poor"));
    });

    it("shows reconnecting and returns to the live state", async () => {
      await holdActive();
      await open();

      await signal({ reconnecting: true });
      expect(status()).toBe(t("calls.reconnecting"));

      await signal({});
      expect(status()).toBe("0:00");
      expect(useCallStore().localCallId).toBe("c1");
    });

    it("keeps the call, its time and mute state across leaving and returning", async () => {
      await holdActive();
      await open();
      await control("mute").trigger("click");
      await router.push("/projects");
      await flushPromises();

      await vi.advanceTimersByTimeAsync(10_000);
      await router.push("/calls/c1");
      await flushPromises();

      expect(status()).toBe("0:10");
      expect(tileOf("me").props("muted")).toBe(true);
      expect(api.hangUp).not.toHaveBeenCalled();
      expect(session.disconnect).not.toHaveBeenCalled();
    });

    it("draws nothing over the rest of the shell", async () => {
      await holdActive();

      await open();

      expect(document.body.querySelector("[role='dialog'], .n-modal-mask")).toBeNull();
    });

    it("follows an end-and-accept to the new call", async () => {
      await holdActive();
      await open();
      api.accept.mockResolvedValueOnce({ call: activeCall("c2", "cem"), connection });
      await useCallStore().accept("c2", { endActive: true });

      await router.push("/calls/c2");
      await flushPromises();

      expect(wrapper!.get("h1").text()).toBe("Cem");
    });
  });

  describe("group calls", () => {
    const states: [string, "JOINED" | "RINGING"][] = [
      ["me", "JOINED"],
      ["bora", "JOINED"],
      ["cem", "RINGING"],
    ];

    async function openGroup(): Promise<void> {
      api.accept.mockResolvedValueOnce({
        call: groupCall(states, { answeredAt: startedAt.toISOString() }),
        connection,
      });
      await useCallStore().accept("g");
      await open("g");
    }

    it.each(["Project Team", "Bora, Cem"])("is headed %s", async (name) => {
      rooms.directory.mockResolvedValue(groupDirectory(name));

      await openGroup();

      expect(wrapper!.get("h1").text()).toBe(name);
      expect(tiles().map((tile) => tile.props("participant").user.id)).toEqual([
        "me",
        "bora",
        "cem",
      ]);
    });

    it("sums up an ended call under the group's name and icon", async () => {
      await openGroup();

      useCallStore().apply(groupCall(states, { status: "ENDED", outcome: "MISSED" }));
      await flushPromises();

      expect(wrapper!.get("h1").text()).toBe("Project Team");
      expect(status()).toBe(t("calls.nobodyAnswered"));
      expect(wrapper!.find(".call-view-summary .call-group-face").exists()).toBe(true);
    });
  });

  describe("one screen share in a group call", () => {
    const states: [string, CallParticipantState][] = [
      ["me", "JOINED"],
      ["bora", "JOINED"],
      ["cem", "JOINED"],
    ];
    const cemScreen = () => ({ userId: "cem", stream: new MediaStream() });
    const confirmation = () => document.body.querySelector(".n-popconfirm");
    const answers = () => [
      ...document.body.querySelectorAll<HTMLButtonElement>(".n-popconfirm__action button"),
    ];

    // A closed popover stays in the page, hidden.
    const asking = () =>
      [...document.body.querySelectorAll<HTMLElement>(".n-popconfirm")].some(
        (popover) => popover.style.display !== "none",
      );

    async function openSharing(change: Partial<CallMediaSignals>): Promise<void> {
      api.accept.mockResolvedValueOnce({
        call: groupCall(states, { answeredAt: startedAt.toISOString() }),
        connection,
      });
      await useCallStore().accept("g");
      await open("g");
      await signal(change);
    }

    async function pressShare(): Promise<void> {
      await control("share").trigger("click");
      await flushPromises();
    }

    it.each(["en", "tr"] as const)("asks first, naming the sharer, in %s", async (locale) => {
      i18n.global.locale.value = locale;
      await openSharing({ remoteScreen: cemScreen() });

      await pressShare();

      expect(confirmation()!.textContent).toContain(
        t("calls.screen.replaceConfirm", { name: "Cem" }),
      );
      expect(session.startScreenShare).not.toHaveBeenCalled();
    });

    it("starts the share within the confirming click", async () => {
      await openSharing({ remoteScreen: cemScreen() });
      await pressShare();
      const confirm = answers()[1]!;
      expect(confirm.textContent).toContain(t("calls.screen.share"));

      confirm.dispatchEvent(new MouseEvent("click"));

      expect(session.startScreenShare).toHaveBeenCalledTimes(1);
    });

    it("changes nothing when cancelled", async () => {
      await openSharing({ remoteScreen: cemScreen() });
      await pressShare();

      answers()[0]!.click();
      await flushPromises();

      expect(session.startScreenShare).not.toHaveBeenCalled();
      expect(wrapper!.findComponent(CallScreenStage).exists()).toBe(true);
    });

    it("shares at once while nobody else does", async () => {
      await openSharing({});

      await pressShare();

      expect(session.startScreenShare).toHaveBeenCalledTimes(1);
      expect(confirmation()).toBeNull();
    });

    it("does not bring the question back with a later share", async () => {
      await openSharing({ remoteScreen: cemScreen() });
      await pressShare();
      expect(asking()).toBe(true);
      await signal({});
      await vi.advanceTimersByTimeAsync(1000);

      await signal({ remoteScreen: cemScreen() });
      await vi.advanceTimersByTimeAsync(1000);

      expect(asking()).toBe(false);
    });

    it("lets both share in a private call without asking", async () => {
      await holdActive();
      await open();
      await signal({ remoteScreen: { userId: "bora", stream: new MediaStream() } });

      await pressShare();

      expect(session.startScreenShare).toHaveBeenCalledTimes(1);
      expect(confirmation()).toBeNull();
    });

    it("names the sharer on the stage, not the group", async () => {
      await openSharing({ remoteScreen: cemScreen() });

      expect(wrapper!.findComponent(CallScreenStage).props("sharer")).toBe("Cem");
    });

    it.each(["en", "tr"] as const)("says who replaced my share in %s", async (locale) => {
      i18n.global.locale.value = locale;
      await openSharing({ localSharing: true });

      await signal({ shareReplacedBy: "cem", remoteScreen: cemScreen() });

      const notice = t("calls.screen.replaced", { name: "Cem" });
      expect(wrapper!.get(".call-view-replaced").text()).toBe(notice);
      expect(wrapper!.get("[role='status']").text()).toBe(notice);
    });

    it("shows no notice for a share I stopped", async () => {
      await openSharing({ localSharing: true });

      await signal({});

      expect(wrapper!.find(".call-view-replaced").exists()).toBe(false);
    });
  });

  describe("a group call the user is not in", () => {
    const others: [string, CallParticipantState][] = [
      ["bora", "JOINED"],
      ["cem", "JOINED"],
      ["ada", "RINGING"],
    ];
    const withMe = (state: CallParticipantState, updatedAt: string) =>
      groupCall([...others, ["me", state]], { updatedAt });
    const shownIds = () => tiles().map((tile) => tile.props("participant").user.id);
    const answeredAt = startedAt.toISOString();

    async function openAs(state?: CallParticipantState): Promise<void> {
      const call = state ? withMe(state, answeredAt) : groupCall(others);
      api.live.mockResolvedValue({ calls: [call] });
      await synced();
      await open("g");
    }

    async function hangUpHere(): Promise<void> {
      api.accept.mockResolvedValueOnce({ call: withMe("JOINED", answeredAt), connection });
      await useCallStore().accept("g");
      await open("g");
      api.hangUp.mockResolvedValue(withMe("LEFT", "2026-05-01T10:01:00.000Z"));
      await control("hang-up").trigger("click");
      await flushPromises();
    }

    it("shows the left state with Rejoin, Open chat and Close after hanging up", async () => {
      await hangUpHere();

      expect(status()).toBe(t("calls.youLeft"));
      expect(shownIds()).toEqual(["bora", "cem"]);
      expect(control("join").text()).toBe(t("calls.rejoin"));
      expect(control("open-chat").exists()).toBe(true);
      expect(control("close").exists()).toBe(true);
      expect(control("hang-up").exists()).toBe(false);
      expect(wrapper!.get("[role='status']").text()).toBe(t("calls.youLeft"));
      expect(shownRoute()).toBe("call");
    });

    it("rejoins after the microphone and shows the live state in place", async () => {
      await hangUpHere();
      const order: string[] = [];
      media.requestMicrophone.mockImplementation(() => {
        order.push("microphone");
        return Promise.resolve({ release: vi.fn() });
      });
      api.join.mockImplementation(() => {
        order.push("join");
        return Promise.resolve({
          call: withMe("JOINED", "2026-05-01T10:02:00.000Z"),
          connection,
        });
      });
      const push = vi.spyOn(router, "push");

      await control("join").trigger("click");
      await flushPromises();

      expect(order).toEqual(["microphone", "join"]);
      expect(api.join).toHaveBeenCalledWith("g", {});
      expect(control("hang-up").exists()).toBe(true);
      expect(control("join").exists()).toBe(false);
      expect(control("close").exists()).toBe(false);
      expect(shownIds()[0]).toBe("me");
      expect(push).not.toHaveBeenCalled();
      expect(shownRoute()).toBe("call");
    });

    it("shows the ended state when the call ends while left", async () => {
      await hangUpHere();

      useCallStore().apply(
        groupCall(
          [
            ["bora", "LEFT"],
            ["me", "LEFT"],
          ],
          { status: "ENDED", outcome: "COMPLETED", updatedAt: "2026-05-01T10:03:00.000Z" },
        ),
      );
      await flushPromises();

      expect(status()).toBe(t("calls.ended"));
      expect(control("join").exists()).toBe(false);
      expect(control("close").exists()).toBe(true);
      expect(shownRoute()).toBe("call");
    });

    it.each<[string, CallParticipantState | undefined]>([
      ["declined", "DECLINED"],
      ["missed", "MISSED"],
      ["was never rung for", undefined],
    ])("says a call is in progress for one the user %s", async (_label, state) => {
      await openAs(state);

      expect(wrapper!.get("h1").text()).toBe("Project Team");
      expect(status()).toBe(t("calls.inProgress"));
      expect(shownIds()).toEqual(["bora", "cem"]);
      for (const tile of tiles()) {
        expect(tile.props()).toMatchObject({ speaking: false, muted: false, stream: null });
      }
      expect(control("join").text()).toBe(t("calls.join"));
      expect(shownRoute()).toBe("call");
    });

    it.each(["en", "tr"] as const)("speaks %s", async (locale) => {
      i18n.global.locale.value = locale;

      await openAs("LEFT");

      expect(status()).toBe(t("calls.youLeft"));
      expect(control("join").text()).toBe(t("calls.rejoin"));
    });

    it("redirects a former participant, who receives no such call", async () => {
      await synced();

      await open("g");

      expect(shownRoute()).toBe("dashboard");
    });

    it("closes to the group's room and leaves the call running", async () => {
      await openAs("LEFT");

      await control("close").trigger("click");
      await flushPromises();

      expect(router.currentRoute.value.fullPath).toBe("/rooms/room-g");
      expect(useCallStore().callInRoom("room-g")).not.toBeNull();
      expect(api.hangUp).not.toHaveBeenCalled();
    });

    it("disables Join while the user is on another call", async () => {
      await holdActive();
      useCallStore().apply(groupCall(others));

      await open("g");

      expect(control("join").attributes("disabled")).toBeDefined();
    });

    it("says why a join failed, in the page", async () => {
      media.requestMicrophone.mockRejectedValue(new MicrophoneUnavailableError());
      await openAs("LEFT");

      await control("join").trigger("click");
      await flushPromises();

      expect(wrapper!.get(".call-view-error").text()).toBe(t("calls.micUnavailable"));
      expect(api.join).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("waits for the end instead of redirecting when the call already ended", async () => {
      api.join.mockRejectedValue(apiError("CALL_ENDED"));
      await openAs("LEFT");
      api.live.mockResolvedValue({ calls: [] });

      await control("join").trigger("click");
      await flushPromises();

      expect(wrapper!.get(".call-view-error").text()).toBe(t("errors.CALL_ENDED"));
      expect(shownRoute()).toBe("call");
    });
  });

  describe("screen share", () => {
    const peerScreen = () => ({ userId: "bora", stream: new MediaStream() });
    const stage = () => wrapper!.findComponent(CallScreenStage);
    const shareLabel = () => control("share").attributes("aria-label");

    async function live(): Promise<void> {
      await holdActive();
      await open();
    }

    it("offers Share only once the call is answered", async () => {
      await startOutgoing();
      await open();
      expect(control("share").exists()).toBe(false);

      useCallStore().apply(activeCall("c1", "bora", startedAt.toISOString()));
      await flushPromises();

      expect(shareLabel()).toBe(t("calls.screen.share"));
    });

    it("offers no Share where the browser cannot capture, but still shows the peer's", async () => {
      media.supportsScreenShare.mockReturnValue(false);
      await live();

      await signal({ remoteScreen: peerScreen() });

      expect(control("share").exists()).toBe(false);
      expect(stage().exists()).toBe(true);
    });

    it("offers no Share for a call held elsewhere", async () => {
      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await synced();

      await open();

      expect(control("share").exists()).toBe(false);
      expect(stage().exists()).toBe(false);
    });

    it("starts the share within the click", async () => {
      await live();

      control("share").element.dispatchEvent(new MouseEvent("click"));

      expect(session.startScreenShare).toHaveBeenCalledTimes(1);
    });

    it("says when the share could not start and keeps the call", async () => {
      await live();
      session.startScreenShare.mockRejectedValue(new ScreenShareError());

      await control("share").trigger("click");
      await flushPromises();

      expect(toast.error).toHaveBeenCalledWith(t("calls.screen.failed"));
      expect(tiles()).toHaveLength(2);
    });

    it("shows my status and Stop, with no preview of my screen", async () => {
      await live();

      await signal({ localSharing: true });

      expect(wrapper!.get(".call-view-sharing").text()).toBe(t("calls.screen.sharing"));
      expect(wrapper!.get("[role='status']").text()).toBe(t("calls.screen.sharing"));
      expect(shareLabel()).toBe(t("calls.screen.stop"));
      expect(stage().exists()).toBe(false);
      expect(wrapper!.find("video").exists()).toBe(false);
      expect(tiles().map((tile) => tile.props("compact"))).toEqual([false, false]);

      await control("share").trigger("click");
      expect(session.stopScreenShare).toHaveBeenCalledTimes(1);
      expect(session.startScreenShare).not.toHaveBeenCalled();
    });

    it("shows the peer's screen with compact tiles below it, and keeps Share enabled", async () => {
      await live();
      const screen = peerScreen();

      await signal({ remoteScreen: screen, speaking: new Set(["bora"]) });

      expect(stage().props()).toMatchObject({ stream: screen.stream, sharer: "Bora" });
      expect(stage().element.nextElementSibling?.querySelector(".call-view-strip")).not.toBeNull();
      expect(tiles().map((tile) => tile.props("compact"))).toEqual([true, true]);
      expect(tileOf("bora").props("speaking")).toBe(true);
      expect(shareLabel()).toBe(t("calls.screen.share"));
      expect(control("share").attributes("disabled")).toBeUndefined();
    });

    it("returns to the voice layout when the share stops", async () => {
      await live();
      await signal({ remoteScreen: peerScreen() });

      await signal({});

      expect(stage().exists()).toBe(false);
      expect(wrapper!.find(".call-view-tiles").exists()).toBe(true);
      expect(tiles().map((tile) => tile.props("compact"))).toEqual([false, false]);
    });

    it("keeps the peer's screen when I stop while both share", async () => {
      await live();
      const screen = peerScreen();
      await signal({ remoteScreen: screen, localSharing: true });
      expect(stage().exists()).toBe(true);
      expect(wrapper!.find(".call-view-sharing").exists()).toBe(true);

      await signal({ remoteScreen: screen });

      expect(stage().exists()).toBe(true);
      expect(wrapper!.find(".call-view-sharing").exists()).toBe(false);
      expect(shareLabel()).toBe(t("calls.screen.share"));
    });

    it("drops the stage when the call ends", async () => {
      await live();
      await signal({ remoteScreen: peerScreen(), localSharing: true });

      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();

      expect(stage().exists()).toBe(false);
      expect(wrapper!.find(".call-view-sharing").exists()).toBe(false);
    });
  });

  describe("camera", () => {
    const cameraControl = () => control("camera");
    const cameraLabel = () => cameraControl().attributes("aria-label");
    // happy-dom only accepts its own MediaStream as a source.
    const bothCameras = () =>
      new Map([
        ["me", new MediaStream()],
        ["bora", new MediaStream()],
      ]);

    it("offers no camera control while calling", async () => {
      await startOutgoing();

      await open();

      expect(cameraControl().exists()).toBe(false);
    });

    it("turns the camera on and off from the dock", async () => {
      await holdActive();
      await open();
      expect(cameraLabel()).toBe(t("calls.camera.turnOn"));

      await cameraControl().trigger("click");
      await flushPromises();
      expect(session.setCamera).toHaveBeenLastCalledWith(true);

      await signal({ localCamera: true, cameras: bothCameras() });
      expect(cameraLabel()).toBe(t("calls.camera.turnOff"));

      await cameraControl().trigger("click");
      await flushPromises();
      expect(session.setCamera).toHaveBeenLastCalledWith(false);
    });

    it("keeps the control disabled until the change settles", async () => {
      await holdActive();
      await open();
      let settle: () => void = () => undefined;
      session.setCamera.mockReturnValue(new Promise<void>((resolve) => (settle = resolve)));

      await cameraControl().trigger("click");
      await flushPromises();
      expect(cameraControl().attributes()).toHaveProperty("disabled");

      settle();
      await flushPromises();
      expect(cameraControl().attributes()).not.toHaveProperty("disabled");
    });

    it("reports a camera error and keeps the call live", async () => {
      await holdActive();
      await open();
      session.setCamera.mockRejectedValue(new CameraError());

      await cameraControl().trigger("click");
      await flushPromises();

      expect(toast.error).toHaveBeenCalledWith(t("calls.camera.failed"));
      expect(api.hangUp).not.toHaveBeenCalled();
      expect(cameraLabel()).toBe(t("calls.camera.turnOn"));
    });

    it("shows each camera on its owner's tile and mirrors only mine", async () => {
      await holdActive();
      await open();
      const cameras = bothCameras();

      await signal({ localCamera: true, cameras });

      expect(tileOf("me").props()).toMatchObject({ stream: cameras.get("me"), mirrored: true });
      expect(tileOf("bora").props()).toMatchObject({
        stream: cameras.get("bora"),
        mirrored: false,
      });
    });

    it("keeps the video on the tiles under a shared screen", async () => {
      await holdActive();
      await open();
      const cameras = bothCameras();

      await signal({ cameras, remoteScreen: { userId: "bora", stream: new MediaStream() } });
      expect(tiles().map((tile) => tile.props("compact"))).toEqual([true, true]);
      expect(tiles().map((tile) => tile.props("stream"))).toEqual([
        cameras.get("me"),
        cameras.get("bora"),
      ]);

      await signal({ cameras });
      expect(tileOf("bora").props("stream")).toBe(cameras.get("bora"));
    });
  });

  describe("paging", () => {
    const others = (count: number, state: CallParticipantState = "JOINED") =>
      Array.from({ length: count }, (_, index): [string, CallParticipantState] => [
        `p${String(index + 1).padStart(2, "0")}`,
        state,
      ]);
    const people = (count: number): [string, CallParticipantState][] => [
      ["me", "JOINED"],
      ...others(count - 1),
    ];
    const answered = (states: [string, CallParticipantState][], updatedAt?: string) =>
      groupCall(states, {
        answeredAt: startedAt.toISOString(),
        ...(updatedAt ? { updatedAt } : {}),
      });
    const shownIds = () => tiles().map((tile) => tile.props("participant").user.id);
    const pageLabel = () => wrapper!.find(".call-view-page");
    const ringingCount = () => wrapper!.find(".call-view-ringing-count");
    const visible = () => [...(session.setVisibleCameras.mock.lastCall![0] as Set<string>)];
    const peerScreen = () => ({ userId: "p01", stream: new MediaStream() });

    function measured(width: number, height: number): void {
      box.width = width;
      box.height = height;
    }

    async function join(states: [string, CallParticipantState][]): Promise<void> {
      api.accept.mockResolvedValueOnce({ call: answered(states), connection });
      await useCallStore().accept("g");
      await open("g");
    }

    async function ring(count: number): Promise<void> {
      const call = groupCall([["me", "JOINED"], ...others(count - 1, "RINGING")], {
        status: "RINGING",
      });
      api.start.mockResolvedValue({ call, connection });
      await useCallStore().start("room-g");
      await open("g");
    }

    async function turn(direction: "previous" | "next"): Promise<void> {
      await control(`${direction}-page`).trigger("click");
      await flushPromises();
    }

    it("pages twenty participants sixteen at a time", async () => {
      measured(1076, 534);
      await join(people(20));

      expect(shownIds()).toHaveLength(16);
      expect(shownIds()[0]).toBe("me");
      expect(pageLabel().text()).toBe("1 / 2");
      expect(control("previous-page").attributes()).toHaveProperty("disabled");

      await turn("next");

      expect(shownIds()).toEqual(["p16", "p17", "p18", "p19"]);
      expect(pageLabel().text()).toBe("2 / 2");
      expect(control("next-page").attributes()).toHaveProperty("disabled");

      await turn("previous");
      expect(shownIds()).toHaveLength(16);
    });

    it("holds eight to a page on a phone", async () => {
      measured(351, 534);
      await join(people(20));

      expect(shownIds()).toHaveLength(8);
      expect(pageLabel().text()).toBe("1 / 3");
    });

    it("shows no controls when everyone fits", async () => {
      measured(1076, 534);
      await join(people(4));

      expect(shownIds()).toHaveLength(4);
      expect(control("next-page").exists()).toBe(false);
      expect(wrapper!.find(".call-view-pagebar").exists()).toBe(false);
    });

    it.each(["en", "tr"] as const)("names the page controls in %s", async (locale) => {
      i18n.global.locale.value = locale;
      await join(people(20));

      expect(control("previous-page").attributes("aria-label")).toBe(t("calls.pages.previous"));
      expect(control("next-page").attributes("aria-label")).toBe(t("calls.pages.next"));
    });

    it("moves back when the last page empties", async () => {
      await join(people(17));
      await turn("next");
      expect(shownIds()).toEqual(["p16"]);

      useCallStore().apply(answered([...people(16), ["p16", "LEFT"]], "2026-05-01T10:01:00.000Z"));
      await flushPromises();

      expect(shownIds()).toHaveLength(16);
      expect(control("next-page").exists()).toBe(false);
    });

    it("moves a camera from a later page ahead of the tiles without one", async () => {
      await join(people(20));

      await signal({ cameras: new Map([["p19", new MediaStream()]]) });

      expect(shownIds().slice(0, 3)).toEqual(["me", "p19", "p01"]);
    });

    it("brings a speaker on a later page forward and leaves them there", async () => {
      await join(people(20));

      await signal({ speaking: new Set(["p18"]) });
      expect(shownIds()[15]).toBe("p18");

      await signal({});
      expect(shownIds()[15]).toBe("p18");

      await turn("next");
      expect(shownIds()).toContain("p15");
    });

    it("stays on the later page when its speaker moves to the first", async () => {
      await join(people(20));
      await turn("next");

      await signal({ speaking: new Set(["p18"]) });

      expect(pageLabel().text()).toBe("2 / 2");
      expect(shownIds()).not.toContain("p18");
    });

    it.each(["en", "tr"] as const)("summarises a large group ringing in %s", async (locale) => {
      i18n.global.locale.value = locale;
      measured(1076, 534);

      await ring(50);

      expect(shownIds()).toEqual(["me"]);
      expect(ringingCount().text()).toBe(i18n.global.t("calls.ringingCount", 49));
      expect(control("next-page").exists()).toBe(false);
    });

    it("keeps ringing tiles for a small group", async () => {
      measured(1076, 534);

      await ring(4);

      expect(shownIds()).toHaveLength(4);
      expect(ringingCount().exists()).toBe(false);
    });

    it("drops the count once nobody is ringing", async () => {
      await ring(20);
      expect(ringingCount().exists()).toBe(true);

      useCallStore().apply(
        answered([["me", "JOINED"], ...others(19, "DECLINED")], "2026-05-01T10:01:00.000Z"),
      );
      await flushPromises();

      expect(ringingCount().exists()).toBe(false);
    });

    it("pages one row under a shared screen", async () => {
      measured(1076, 534);
      await join(people(20));

      await signal({ remoteScreen: peerScreen() });

      expect(shownIds()).toHaveLength(5);
      expect(tiles().every((tile) => tile.props("compact"))).toBe(true);
      expect(pageLabel().text()).toBe("1 / 4");
    });

    it("returns to the first page when the layout switches", async () => {
      await join(people(20));
      await turn("next");

      await signal({ remoteScreen: peerScreen() });
      expect(shownIds()[0]).toBe("me");

      await turn("next");
      await signal({});
      expect(shownIds()[0]).toBe("me");
    });

    it("asks for the cameras on the shown page only", async () => {
      await join(people(20));
      expect(visible()).toEqual(shownIds());

      await turn("next");

      expect(visible()).toEqual(["p16", "p17", "p18", "p19"]);
    });

    it("asks for no camera away from the view, and again on return", async () => {
      await join(people(4));

      await router.push("/");
      await flushPromises();
      expect(visible()).toEqual([]);

      await router.push("/calls/g");
      await flushPromises();
      expect(visible()).toEqual(["me", "p01", "p02", "p03"]);
    });
  });

  describe("ended", () => {
    it("shows the outcome and duration until the user leaves", async () => {
      await holdActive();
      await open();

      useCallStore().apply({
        ...endedCall("c1", "COMPLETED"),
        answeredAt: startedAt.toISOString(),
        endedAt: new Date(startedAt.getTime() + 125_000).toISOString(),
      });
      await flushPromises();
      await vi.advanceTimersByTimeAsync(60_000);

      expect(status()).toBe(t("calls.ended"));
      expect(wrapper!.text()).toContain(t("calls.duration", { duration: "2:05" }));
      expect(control("mute").exists()).toBe(false);
      expect(shownRoute()).toBe("call");
    });

    it.each([
      ["MISSED", "calls.noAnswer"],
      ["DECLINED", "calls.declinedBy"],
    ] as const)("explains a %s outgoing call without a duration", async (outcome, key) => {
      await startOutgoing();
      await open();

      useCallStore().apply({ ...endedCall("c1", outcome), callerId: "me" });
      await flushPromises();

      expect(status()).toBe(t(key, { name: "Bora" }));
      expect(wrapper!.find(".call-view-duration").exists()).toBe(false);
    });

    it("opens the call's room", async () => {
      await holdActive();
      await open();
      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();

      await control("open-chat").trigger("click");
      await flushPromises();

      expect(router.currentRoute.value.fullPath).toBe("/rooms/room-c1");
    });

    it("closes back to the previous panel page", async () => {
      router = testRouter(createWebHistory());
      await router.push("/rooms/room-origin");
      await holdActive();
      await open();
      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();
      const back = vi.spyOn(router, "back");
      const replace = vi.spyOn(router, "replace");

      await control("close").trigger("click");

      expect(back).toHaveBeenCalledTimes(1);
      expect(replace).not.toHaveBeenCalled();
    });

    it("closes to the call's room when the view is the tab's first page", async () => {
      await holdActive();
      router = testRouter(createMemoryHistory());
      await open();
      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();
      const back = vi.spyOn(router, "back");

      await control("close").trigger("click");
      await flushPromises();

      expect(back).not.toHaveBeenCalled();
      expect(router.currentRoute.value.fullPath).toBe("/rooms/room-c1");
    });

    it("offers no Close while the call is live", async () => {
      await holdActive();

      await open();

      expect(control("close").exists()).toBe(false);
    });

    it("leaves no end notice behind when the other side hangs up", async () => {
      await holdActive();
      await open();

      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();
      await router.push("/projects");
      await flushPromises();

      expect(useCallStore().lastEnded).toBeNull();
    });

    it("keeps the end notice of a call the view does not show", async () => {
      await holdActive();
      await open();
      await router.push("/projects");

      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();

      expect(useCallStore().lastEnded?.id).toBe("c1");
    });

    it("stays on the view when the audio cannot connect", async () => {
      media.connectCallMedia.mockRejectedValue(new Error("ice failed"));
      api.hangUp.mockResolvedValue(endedCall("c1", "CANCELLED"));
      await open();

      await expect(startOutgoing()).rejects.toThrow("ice failed");
      await flushPromises();

      expect(status()).toBe(t("calls.ended"));
      expect(shownRoute()).toBe("call");
    });
  });

  describe("held elsewhere", () => {
    it("offers no camera control and shows no video", async () => {
      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await synced();

      await open();

      expect(control("camera").exists()).toBe(false);
      expect(wrapper!.find("video").exists()).toBe(false);
    });

    it("says the call is on another tab or device and sends nothing", async () => {
      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await synced();

      await open();

      expect(status()).toBe(t("calls.elsewhere"));
      expect(tiles()).toHaveLength(2);
      expect(tiles().every((tile) => !tile.props("muted") && !tile.props("speaking"))).toBe(true);
      expect(control("mute").exists()).toBe(false);
      expect(control("hang-up").exists()).toBe(false);
      expect(api.hangUp).not.toHaveBeenCalled();
      expect(api.accept).not.toHaveBeenCalled();
      expect(media.requestMicrophone).not.toHaveBeenCalled();
    });

    it("switches to the live state in place when a ringing call is accepted", async () => {
      api.live.mockResolvedValue({ calls: [ringingForMe("c1")] });
      await synced();
      await open();
      expect(status()).toBe(t("calls.ringingHere"));
      expect(tileOf("me").props("ringing")).toBe(true);

      let answer: (value: unknown) => void = () => undefined;
      api.accept.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      const accepting = useCallStore().accept("c1");
      await flushPromises();
      useCallStore().apply(activeCall("c1"));
      await flushPromises();
      expect(wrapper!.text()).not.toContain(t("calls.elsewhere"));

      answer({ call: activeCall("c1"), connection });
      await accepting;
      await flushPromises();

      expect(control("hang-up").exists()).toBe(true);
    });
  });

  describe("announcements", () => {
    function recordAnnouncements(): string[] {
      const region = wrapper!.get("[role='status']").element;
      const heard: string[] = [];
      new MutationObserver(() => heard.push(region.textContent!.trim())).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
      return heard;
    }

    it("uses the other participant's label as the heading", async () => {
      await holdActive();

      await open();

      expect(wrapper!.findAll("h1").map((heading) => heading.text())).toEqual(["Bora"]);
    });

    it("announces each change once and never the elapsed time", async () => {
      await startOutgoing();
      await open();
      expect(wrapper!.get("[role='status']").text()).toBe(t("calls.calling"));
      const heard = recordAnnouncements();

      useCallStore().apply(activeCall("c1", "bora", startedAt.toISOString()));
      await flushPromises();
      await vi.advanceTimersByTimeAsync(5_000);
      await signal({ speaking: new Set(["bora"]) });
      await signal({ reconnecting: true });
      await signal({});
      useCallStore().apply(endedCall("c1", "COMPLETED"));
      await flushPromises();

      expect(heard).toEqual([
        t("calls.live"),
        t("calls.reconnecting"),
        t("calls.live"),
        t("calls.ended"),
      ]);
      expect(wrapper!.findAll("[role='status']")).toHaveLength(1);
    });

    it("keeps one live region from loading onwards", async () => {
      await open();
      const region = wrapper!.get("[role='status']").element;

      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await synced();
      await flushPromises();

      expect(wrapper!.get("[role='status']").element).toBe(region);
    });
  });

  describe("unknown calls", () => {
    it("shows a loading state until the live calls load, then the call", async () => {
      await open();
      expect(wrapper!.find(".n-spin").exists()).toBe(true);
      expect(shownRoute()).toBe("call");

      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await synced();
      await flushPromises();

      expect(wrapper!.get("h1").text()).toBe("Bora");
    });

    it("replaces a call I am not part of with the dashboard", async () => {
      await synced();
      const replace = vi.spyOn(router, "replace");

      await open("someone-else");

      expect(replace).toHaveBeenCalledWith({ name: "dashboard" });
      expect(shownRoute()).toBe("dashboard");
    });

    it("redirects once loading shows the call is not live, as after a reload", async () => {
      await open();

      await synced();
      await flushPromises();

      expect(shownRoute()).toBe("dashboard");
    });

    it("does not redirect while the user navigates somewhere else", async () => {
      await holdActive();
      await synced();
      api.live.mockResolvedValue({ calls: [activeCall("c1")] });
      await open();

      await router.push("/projects");
      await flushPromises();

      expect(shownRoute()).toBe("projects");
    });
  });
});
