import { type CallParticipantState, type CallStatus, type CallView } from "@abinest/contracts";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { createMemoryHistory, createRouter, type Router } from "vue-router";

import { UNLOADED_CALL_KEY, useCalls } from "@/composables/useCalls";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({
  live: vi.fn(),
  start: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  hangUp: vi.fn(),
  join: vi.fn(),
}));
const sounds = vi.hoisted(() => ({
  startRingtone: vi.fn(),
  stopRingtone: vi.fn(),
  playWaitingTone: vi.fn(),
}));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));
const realtime = vi.hoisted(() => ({
  events: new Set<(event: unknown) => void>(),
  connects: new Set<() => void>(),
}));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));
vi.mock("@/lib/call-sounds", () => sounds);
vi.mock("@/composables/useRealtimeSocket", () => ({
  onRealtimeEvent: (listener: (event: unknown) => void) => {
    realtime.events.add(listener);
    return () => realtime.events.delete(listener);
  },
  onRealtimeConnect: (listener: () => void) => {
    realtime.connects.add(listener);
    return () => realtime.connects.delete(listener);
  },
}));

const stamp = "2026-05-01T10:00:00.000Z";

function view(
  id: string,
  status: CallStatus,
  states: Record<string, CallParticipantState>,
): CallView {
  return {
    id,
    roomId: `room-${id}`,
    roomKind: "PRIVATE",
    status,
    outcome: status === "ENDED" ? "COMPLETED" : null,
    callerId: Object.keys(states)[0]!,
    ringExpiresAt: stamp,
    answeredAt: null,
    endedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
    participants: Object.entries(states).map(([userId, state]) => ({
      user: { id: userId, email: `${userId}@example.com`, name: userId, avatarUpdatedAt: null },
      state,
      joinedAt: null,
      leftAt: null,
    })),
  };
}

const ringingMe = view("in", "RINGING", { bora: "JOINED", me: "RINGING" });
const joined = view("c1", "ACTIVE", { bora: "JOINED", me: "JOINED" });
const over = view("c1", "ENDED", { bora: "LEFT", me: "LEFT" });

const Shell = defineComponent({
  setup() {
    useCalls();
    return () => h("div");
  },
});

function emit(event: unknown): void {
  for (const listener of realtime.events) {
    listener(event);
  }
}

async function reconnect(): Promise<void> {
  for (const listener of realtime.connects) {
    listener();
  }
  await flushPromises();
}

function testRouter(): Router {
  const page = { render: () => h("div") };
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "dashboard", component: page },
      { path: "/calls/:callId", name: "call", component: page },
    ],
  });
}

describe("useCalls", () => {
  const session = { setMuted: vi.fn(), setVisibleCameras: vi.fn(), disconnect: vi.fn() };
  let wrapper: VueWrapper | undefined;
  let router: Router;

  /** A fresh page load of this tab: new stores, same session storage. */
  async function loadPage(): Promise<VueWrapper> {
    wrapper?.unmount();
    const pinia = createPinia();
    setActivePinia(pinia);
    useAuthStore().setUser({ id: "me" } as never);
    router = testRouter();
    await router.push("/");
    wrapper = mount(Shell, { global: { plugins: [pinia, router] } });
    await flushPromises();
    return wrapper;
  }

  async function holdCall(): Promise<void> {
    api.accept.mockResolvedValue({ call: joined, connection: { token: "t" } });
    await useCallStore().accept("c1");
  }

  function hidePage(): void {
    globalThis.dispatchEvent(new Event("pagehide"));
  }

  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    realtime.events.clear();
    realtime.connects.clear();
    api.live.mockResolvedValue({ calls: [] });
    api.hangUp.mockResolvedValue(over);
    media.requestMicrophone.mockResolvedValue({ release: vi.fn() });
    media.connectCallMedia.mockResolvedValue(session);
    session.disconnect.mockResolvedValue(undefined);
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  describe("realtime", () => {
    it("loads the live calls on mount and again on every connect", async () => {
      await loadPage();
      expect(api.live).toHaveBeenCalledTimes(1);

      api.live.mockResolvedValue({ calls: [ringingMe] });
      await reconnect();

      expect(api.live).toHaveBeenCalledTimes(2);
      expect(useCallStore().incoming?.id).toBe("in");
    });

    it("clears a call that ended while disconnected", async () => {
      api.live.mockResolvedValueOnce({ calls: [ringingMe] });
      await loadPage();
      expect(useCallStore().incoming?.id).toBe("in");

      await reconnect();

      expect(useCallStore().incoming).toBeNull();
    });

    it("applies call.updated and ignores other events", async () => {
      await loadPage();

      emit({ type: "call.updated", call: ringingMe });
      emit({ type: "directory.changed" });

      expect(useCallStore().liveCalls).toEqual([ringingMe]);
    });

    it("stops listening once unmounted", async () => {
      const shell = await loadPage();

      shell.unmount();
      wrapper = undefined;

      expect(realtime.events.size).toBe(0);
      expect(realtime.connects.size).toBe(0);
    });
  });

  describe("navigation", () => {
    const connection = { token: "t" };
    const outgoing = view("c1", "RINGING", { me: "JOINED", bora: "RINGING" });

    function shownPath(): string {
      return router.currentRoute.value.fullPath;
    }

    it("opens the call view as a new history entry when a start is accepted", async () => {
      await loadPage();
      const push = vi.spyOn(router, "push");
      api.start.mockResolvedValue({ call: outgoing, connection });

      await useCallStore().start("room-c1");
      await flushPromises();

      expect(shownPath()).toBe("/calls/c1");
      expect(push).toHaveBeenCalledTimes(1);
    });

    it("opens the call view without waiting for the audio", async () => {
      await loadPage();
      api.start.mockResolvedValue({ call: outgoing, connection });
      media.connectCallMedia.mockReturnValue(new Promise(() => undefined));

      void useCallStore().start("room-c1");
      await flushPromises();

      expect(shownPath()).toBe("/calls/c1");
    });

    it("opens the call view on accept", async () => {
      await loadPage();

      await holdCall();
      await flushPromises();

      expect(shownPath()).toBe("/calls/c1");
    });

    it("moves to the new call's view on end-and-accept", async () => {
      await loadPage();
      await holdCall();
      await flushPromises();
      const next = view("c2", "ACTIVE", { cem: "JOINED", me: "JOINED" });
      api.accept.mockResolvedValue({ call: next, connection });

      await useCallStore().accept("c2", { endActive: true });
      await flushPromises();

      expect(shownPath()).toBe("/calls/c2");
    });

    it("does not push again when the view is already shown", async () => {
      await loadPage();
      await router.push("/calls/c1");
      const push = vi.spyOn(router, "push");

      await holdCall();
      await flushPromises();

      expect(push).not.toHaveBeenCalled();
    });

    it("adds no history entry for a join made from the call's own view", async () => {
      await loadPage();
      await router.push("/calls/c1");
      const push = vi.spyOn(router, "push");
      api.join.mockResolvedValue({
        call: { ...joined, roomKind: "GROUP" },
        connection: { token: "t" },
      });

      await useCallStore().join("c1");
      await flushPromises();

      expect(useCallStore().localCallId).toBe("c1");
      expect(push).not.toHaveBeenCalled();
    });

    it("stays put when the server rejects the start", async () => {
      await loadPage();
      api.start.mockRejectedValue(new Error("CALL_IN_PROGRESS"));

      await expect(useCallStore().start("room-c1")).rejects.toThrow();
      await flushPromises();

      expect(shownPath()).toBe("/");
    });

    it("stays put when the microphone is denied", async () => {
      await loadPage();
      media.requestMicrophone.mockRejectedValue(new Error("denied"));

      await expect(useCallStore().start("room-c1")).rejects.toThrow();
      await flushPromises();

      expect(shownPath()).toBe("/");
    });

    it("stays put when the call ended before the response", async () => {
      await loadPage();
      emit({ type: "call.updated", call: over });

      await holdCall();
      await flushPromises();

      expect(shownPath()).toBe("/");
    });

    it("stays put for a call held by another tab or device", async () => {
      api.live.mockResolvedValue({ calls: [joined] });

      await loadPage();
      emit({ type: "call.updated", call: joined });
      await flushPromises();

      expect(shownPath()).toBe("/");
    });

    it("stays on the current page when the held call ends", async () => {
      await loadPage();
      await holdCall();
      await flushPromises();
      await router.push("/");

      emit({ type: "call.updated", call: over });
      await flushPromises();

      expect(shownPath()).toBe("/");
    });
  });

  describe("ringtone", () => {
    const ringing = () => {
      const started = sounds.startRingtone.mock.invocationCallOrder.at(-1) ?? 0;
      const stopped = sounds.stopRingtone.mock.invocationCallOrder.at(-1) ?? 0;
      return started > stopped;
    };

    it.each([
      ["answered on another device", view("in", "ACTIVE", { bora: "JOINED", me: "JOINED" })],
      ["cancelled by the caller", view("in", "ENDED", { bora: "LEFT", me: "MISSED" })],
    ])("rings for an incoming call and stops once it is %s", async (_label, next) => {
      await loadPage();
      expect(ringing()).toBe(false);

      emit({ type: "call.updated", call: ringingMe });
      await flushPromises();
      expect(ringing()).toBe(true);

      emit({ type: "call.updated", call: next });
      await flushPromises();
      expect(ringing()).toBe(false);
    });

    it("stays silent in do-not-disturb", async () => {
      await loadPage();
      useAuthStore().setUser({ id: "me", availability: "DO_NOT_DISTURB" } as never);

      emit({ type: "call.updated", call: ringingMe });
      await flushPromises();

      expect(sounds.startRingtone).not.toHaveBeenCalled();
      expect(useCallStore().incoming?.id).toBe("in");
    });

    it("goes quiet when do-not-disturb is turned on while ringing", async () => {
      await loadPage();
      emit({ type: "call.updated", call: ringingMe });
      await flushPromises();

      useAuthStore().setUser({ id: "me", availability: "DO_NOT_DISTURB" } as never);
      await flushPromises();

      expect(ringing()).toBe(false);
    });

    it("plays one short tone per waiting call instead of ringing", async () => {
      await loadPage();
      await holdCall();
      const waiting = view("w1", "RINGING", { cem: "JOINED", me: "RINGING" });

      emit({ type: "call.updated", call: waiting });
      await flushPromises();
      emit({ type: "call.updated", call: waiting });
      await flushPromises();

      expect(sounds.playWaitingTone).toHaveBeenCalledTimes(1);
      expect(sounds.startRingtone).not.toHaveBeenCalled();

      emit({ type: "call.updated", call: view("w2", "RINGING", { dan: "JOINED", me: "RINGING" }) });
      await flushPromises();
      expect(sounds.playWaitingTone).toHaveBeenCalledTimes(2);
    });

    it("keeps a waiting call silent in do-not-disturb", async () => {
      await loadPage();
      await holdCall();
      useAuthStore().setUser({ id: "me", availability: "DO_NOT_DISTURB" } as never);

      emit({ type: "call.updated", call: view("w1", "RINGING", { cem: "JOINED", me: "RINGING" }) });
      await flushPromises();

      expect(sounds.playWaitingTone).not.toHaveBeenCalled();
      expect(useCallStore().waiting).toHaveLength(1);
    });

    it("stops when the shell unmounts", async () => {
      const shell = await loadPage();
      emit({ type: "call.updated", call: ringingMe });
      await flushPromises();

      shell.unmount();
      wrapper = undefined;

      expect(ringing()).toBe(false);
    });
  });

  describe("another tab or device", () => {
    it("never hangs up a joined call it holds no media for", async () => {
      api.live.mockResolvedValue({ calls: [joined] });

      await loadPage();
      await reconnect();
      emit({ type: "call.updated", call: joined });
      await flushPromises();

      expect(api.hangUp).not.toHaveBeenCalled();
      expect(useCallStore().isBusy).toBe(true);
    });

    it("leaves the call alone when a tab without media reloads", async () => {
      api.live.mockResolvedValue({ calls: [joined] });
      await loadPage();

      hidePage();
      await loadPage();

      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBeNull();
      expect(api.hangUp).not.toHaveBeenCalled();
    });

    it("does not hang up its own call on a reconnect", async () => {
      await loadPage();
      await holdCall();
      api.live.mockResolvedValue({ calls: [joined] });

      await reconnect();

      expect(api.hangUp).not.toHaveBeenCalled();
      expect(useCallStore().localCallId).toBe("c1");
    });
  });

  describe("reload during a call", () => {
    async function reloadWithCall(): Promise<void> {
      await loadPage();
      await holdCall();
      hidePage();
    }

    it("records the call and drops its media as the page unloads", async () => {
      await reloadWithCall();

      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBe("c1");
      expect(session.disconnect).toHaveBeenCalled();
      expect(api.hangUp).not.toHaveBeenCalled();
    });

    it("hangs the call up once the same tab loads again", async () => {
      await reloadWithCall();
      api.live.mockResolvedValue({ calls: [joined] });

      await loadPage();

      expect(api.hangUp.mock.calls).toEqual([["c1"]]);
      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBeNull();
    });

    it("forgets a call that already ended before the reload finished", async () => {
      await reloadWithCall();

      await loadPage();

      expect(api.hangUp).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBeNull();
    });

    it("keeps trying until the API can be reached", async () => {
      await reloadWithCall();
      api.live.mockRejectedValueOnce(new Error("offline"));
      await loadPage();
      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBe("c1");

      api.live.mockResolvedValue({ calls: [joined] });
      api.hangUp.mockRejectedValueOnce(new Error("offline"));
      await reconnect();
      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBe("c1");

      await reconnect();
      expect(api.hangUp).toHaveBeenCalledTimes(2);
      expect(sessionStorage.getItem(UNLOADED_CALL_KEY)).toBeNull();
    });

    it("hangs up when restored from the back-forward cache", async () => {
      await reloadWithCall();
      api.live.mockResolvedValue({ calls: [joined] });

      globalThis.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
      await flushPromises();

      expect(api.hangUp.mock.calls).toEqual([["c1"]]);
    });

    it("still works when session storage is unavailable", async () => {
      for (const method of ["getItem", "setItem", "removeItem"] as const) {
        vi.spyOn(sessionStorage, method).mockImplementation(() => {
          throw new Error("blocked");
        });
      }
      api.live.mockResolvedValue({ calls: [joined] });
      await loadPage();
      await holdCall();

      expect(hidePage).not.toThrow();
      expect(session.disconnect).toHaveBeenCalled();
    });
  });

  describe("leaving the shell", () => {
    it("keeps the call when another layout replaces the shell", async () => {
      const shell = await loadPage();
      await holdCall();

      shell.unmount();
      wrapper = undefined;

      expect(useCallStore().localCallId).toBe("c1");
      expect(session.disconnect).not.toHaveBeenCalled();
    });

    it("releases the media on sign out", async () => {
      await loadPage();
      await holdCall();

      useAuthStore().clearSession();
      await flushPromises();

      expect(session.disconnect).toHaveBeenCalled();
      expect(useCallStore().liveCalls).toEqual([]);
    });
  });
});
