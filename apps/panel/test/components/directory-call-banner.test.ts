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

import DirectoryCallBanner from "@/components/call/DirectoryCallBanner.vue";
import { type CallMediaSignals, IDLE_CALL_SIGNALS } from "@/lib/call-media";
import { i18n } from "@/plugins/i18n";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({ live: vi.fn(), start: vi.fn(), accept: vi.fn(), hangUp: vi.fn() }));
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

describe("DirectoryCallBanner", () => {
  const session = {
    setMuted: vi.fn(),
    setCamera: vi.fn(),
    setVisibleCameras: vi.fn(),
    disconnect: vi.fn(),
  };
  let router: Router;
  let wrapper: VueWrapper;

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
        { path: "/rooms/:roomId", name: "rooms", component: empty },
        { path: "/calls/:callId", name: "call", component: empty },
      ],
    });
    await router.push("/");
    mountWithDirectory();
  });

  afterEach(() => {
    useCallStore().reset();
    wrapper.unmount();
    vi.useRealTimers();
  });

  function mountWithDirectory(): void {
    wrapper = mount(DirectoryCallBanner, { global: { plugins: [i18n, router, queryPlugin()] } });
  }

  /** The directory is read on mount, so a test that changes it needs a fresh one. */
  function remount(): void {
    wrapper.unmount();
    mountWithDirectory();
  }

  const banner = () => wrapper.find("section");
  const control = (action: string) => wrapper.get(`[data-action='${action}']`);

  async function holdActive(): Promise<void> {
    api.accept.mockResolvedValue({
      call: activeCall("c1", "bora", startedAt.toISOString()),
      connection,
    });
    await useCallStore().accept("c1");
    await flushPromises();
  }

  it.each([
    ["there is no call", () => undefined],
    ["a call only rings for me", () => useCallStore().apply(ringingForMe("in"))],
    ["another tab or device holds the call", () => useCallStore().apply(activeCall("elsewhere"))],
  ])("is absent when %s", async (_label, arrange) => {
    arrange();
    await flushPromises();

    expect(banner().exists()).toBe(false);
  });

  it.each(["en", "tr"] as const)("names the call, person and controls in %s", async (locale) => {
    i18n.global.locale.value = locale;

    await holdActive();

    expect(banner().attributes("aria-label")).toBe(t("calls.activeCall"));
    expect(banner().text()).toContain("Bora");
    expect(wrapper.get(".directory-call-open").attributes("aria-label")).toBe(
      t("calls.openCall", { name: "Bora" }),
    );
    expect(control("mute").attributes("aria-label")).toBe(t("calls.mute"));
    expect(control("hang-up").attributes("aria-label")).toBe(t("calls.hangUp"));
    expect(wrapper.find("[data-action='devices']").exists()).toBe(false);
    expect(wrapper.find("[data-action='audio-settings']").exists()).toBe(false);
    expect(wrapper.find("[role='status']").exists()).toBe(false);
  });

  it.each(["Project Team", "Bora, Cem"])("names the group call %s", async (name) => {
    rooms.directory.mockResolvedValue(groupDirectory(name));
    remount();
    api.accept.mockResolvedValue({
      call: groupCall([
        ["bora", "JOINED"],
        ["me", "JOINED"],
      ]),
      connection,
    });

    await useCallStore().accept("g");
    await flushPromises();

    expect(wrapper.get(".call-identity-name").text()).toBe(name);
    expect(wrapper.get(".directory-call-open").attributes("aria-label")).toBe(
      t("calls.openCall", { name }),
    );
    expect(banner().find(".call-group-face").exists()).toBe(true);
    expect(banner().find(".person-avatar").exists()).toBe(false);
  });

  it("shows Calling while the outgoing call rings", async () => {
    api.start.mockResolvedValue({ call: outgoingCall("c1"), connection });

    await useCallStore().start("room-c1");
    await flushPromises();

    expect(wrapper.get(".call-identity-status").text()).toBe(t("calls.calling"));
  });

  it("counts the time since the answer", async () => {
    await holdActive();

    await vi.advanceTimersByTimeAsync(75_000);

    expect(wrapper.get(".call-identity-status").text()).toBe("1:15");
  });

  it("opens the call view, closing the drawer, without touching the call", async () => {
    await holdActive();

    await wrapper.get(".directory-call-open").trigger("click");
    await flushPromises();

    expect(router.currentRoute.value.fullPath).toBe("/calls/c1");
    expect(wrapper.emitted("navigate")).toHaveLength(1);
    expect(session.disconnect).not.toHaveBeenCalled();
  });

  it("steps aside on the held call's view and returns afterwards", async () => {
    await holdActive();

    await router.push("/calls/c1");
    await flushPromises();
    expect(banner().exists()).toBe(false);

    await router.push("/");
    await flushPromises();
    expect(banner().exists()).toBe(true);
  });

  it("stays on the view of another call", async () => {
    await holdActive();

    await router.push("/calls/other");
    await flushPromises();

    expect(banner().text()).toContain("Bora");
  });

  it("mutes", async () => {
    await holdActive();

    await control("mute").trigger("click");
    await flushPromises();

    expect(session.setMuted).toHaveBeenCalledWith(true);
    expect(control("mute").attributes("aria-pressed")).toBe("true");
  });

  it("shows the muted state in words, not only on the button", async () => {
    await holdActive();
    expect(wrapper.find(".call-identity-muted").exists()).toBe(false);

    await control("mute").trigger("click");
    await flushPromises();

    expect(wrapper.get(".call-identity-muted").text()).toBe(t("calls.mutedBadge"));
  });

  it("rings around the face while unanswered and shows the live dot once connected", async () => {
    api.start.mockResolvedValue({ call: outgoingCall("c1"), connection });
    await useCallStore().start("room-c1");
    await flushPromises();
    expect(wrapper.find(".call-identity-face--ringing").exists()).toBe(true);
    expect(wrapper.find(".call-identity-live").exists()).toBe(false);

    useCallStore().apply(activeCall("c1", "bora", startedAt.toISOString()));
    await flushPromises();

    expect(wrapper.find(".call-identity-face--ringing").exists()).toBe(false);
    expect(wrapper.find(".call-identity-live").exists()).toBe(true);
  });

  it("hangs up and disappears", async () => {
    await holdActive();
    api.hangUp.mockResolvedValue(endedCall("c1", "COMPLETED"));

    await control("hang-up").trigger("click");
    await flushPromises();

    expect(api.hangUp).toHaveBeenCalledWith("c1");
    expect(banner().exists()).toBe(false);
  });

  it("goes away when the other side ends the call", async () => {
    await holdActive();

    useCallStore().apply(endedCall("c1", "COMPLETED"));
    await flushPromises();

    expect(banner().exists()).toBe(false);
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
      expect(wrapper.find(".directory-call-open").exists()).toBe(true);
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
        expect(wrapper.get(".directory-call-open").attributes("aria-describedby")).toBe(
          indicator().attributes("id"),
        );
      },
    );

    it("goes away when the peer stops", async () => {
      await holdActive();
      await signal({ remoteScreen: peerScreen() });

      await signal({});

      expect(indicator().exists()).toBe(false);
      expect(wrapper.get(".directory-call-open").attributes("aria-describedby")).toBeUndefined();
    });

    const ownMark = () => wrapper.find(".call-identity-own-share");
    const description = () => wrapper.get(".directory-call-open").attributes("aria-describedby");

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

      expect(banner().exists()).toBe(false);
      expect(indicator().exists()).toBe(false);
    });
  });
});
