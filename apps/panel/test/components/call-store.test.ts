import { type CallParticipantState, type CallStatus, type CallView } from "@abinest/contracts";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({
  config: vi.fn(),
  live: vi.fn(),
  start: vi.fn(),
  accept: vi.fn(),
  decline: vi.fn(),
  hangUp: vi.fn(),
}));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/lib/call-media", () => media);

const stamp = "2026-05-01T10:00:00.000Z";
const connection = { url: "wss://chat.example.com/livekit", token: "jwt" };

function participant(id: string, state: CallParticipantState) {
  return {
    user: { id, email: `${id}@example.com`, name: id, avatarUpdatedAt: null },
    state,
    joinedAt: null,
    leftAt: null,
  };
}

function view(
  id: string,
  status: CallStatus,
  states: Record<string, CallParticipantState>,
  overrides: Partial<CallView> = {},
): CallView {
  return {
    id,
    roomId: `room-${id}`,
    status,
    outcome: status === "ENDED" ? "COMPLETED" : null,
    callerId: Object.keys(states)[0]!,
    ringExpiresAt: stamp,
    answeredAt: null,
    endedAt: null,
    createdAt: stamp,
    participants: Object.entries(states).map(([userId, state]) => participant(userId, state)),
    ...overrides,
  };
}

const outgoing = (id = "out") => view(id, "RINGING", { me: "JOINED", bora: "RINGING" });
const ringingMe = (id = "in", from = "bora") =>
  view(id, "RINGING", { [from]: "JOINED", me: "RINGING" });
const active = (id: string, other = "bora") =>
  view(id, "ACTIVE", { [other]: "JOINED", me: "JOINED" });
const endedCall = (id: string) => view(id, "ENDED", { bora: "LEFT", me: "LEFT" });

describe("call store", () => {
  let microphone: { track: object; release: ReturnType<typeof vi.fn> };
  let session: { setMuted: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.resetAllMocks();
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    microphone = { track: {}, release: vi.fn() };
    session = {
      setMuted: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    media.requestMicrophone.mockResolvedValue(microphone);
    media.connectCallMedia.mockResolvedValue(session);
  });

  async function holding(call: CallView) {
    const store = useCallStore();
    api.accept.mockResolvedValueOnce({ call, connection });
    await store.accept(call.id);
    return store;
  }

  describe("derived states", () => {
    it("starts idle", () => {
      const store = useCallStore();

      expect([store.phase, store.incoming, store.waiting, store.isBusy]).toEqual([
        "idle",
        null,
        [],
        false,
      ]);
    });

    it("is outgoing while the call this tab started rings", async () => {
      const store = useCallStore();
      api.start.mockResolvedValue({ call: outgoing(), connection });

      await store.start("room-out");

      expect(store.phase).toBe("outgoing");
      expect(store.incoming).toBeNull();
      expect(store.isBusy).toBe(true);
      expect(store.otherParticipantOf(store.current!)?.user.id).toBe("bora");

      store.apply(view("out", "ACTIVE", { me: "JOINED", bora: "JOINED" }));
      expect(store.phase).toBe("in-call");
    });

    it("shows a call ringing for me as incoming, until my participation leaves RINGING", () => {
      const store = useCallStore();

      store.apply(ringingMe());

      expect(store.incoming?.id).toBe("in");
      expect(store.phase).toBe("idle");
      expect(store.isBusy).toBe(false);

      store.apply(active("in"));
      expect(store.incoming).toBeNull();
    });

    it("never treats my own unanswered call from another tab as incoming", () => {
      const store = useCallStore();

      store.apply(outgoing());

      expect(store.incoming).toBeNull();
      expect(store.phase).toBe("idle");
      expect(store.isBusy).toBe(true);
    });

    it("is in a call when this tab holds an active one", async () => {
      const store = await holding(active("c1"));

      expect(store.phase).toBe("in-call");
      expect(store.current?.id).toBe("c1");
      expect(store.incoming).toBeNull();
    });

    it("moves further calls into call waiting while this tab holds one", async () => {
      const store = await holding(active("c1"));

      store.apply(ringingMe("w2", "cem"));
      store.apply({ ...ringingMe("w1", "dan"), createdAt: "2026-05-01T09:00:00.000Z" });

      expect(store.incoming).toBeNull();
      expect(store.waiting.map((call) => call.id)).toEqual(["w1", "w2"]);
    });

    it("rings in a tab that holds no media, even if the user is on a call elsewhere", () => {
      const store = useCallStore();

      store.apply(active("elsewhere", "cem"));
      store.apply(ringingMe());

      expect(store.incoming?.id).toBe("in");
      expect(store.waiting).toEqual([]);
      expect(store.isBusy).toBe(true);
    });

    it("finds a room's live call", () => {
      const store = useCallStore();

      store.apply(ringingMe());

      expect(store.callInRoom("room-in")?.id).toBe("in");
      expect(store.callInRoom("room-other")).toBeNull();
    });
  });

  describe("ordering", () => {
    it("never lets an ended call come back or an active call ring again", () => {
      const store = useCallStore();

      store.apply(active("c1"));
      store.apply(ringingMe("c1"));
      expect(store.calls.c1?.status).toBe("ACTIVE");

      store.apply(endedCall("c1"));
      store.apply(active("c1"));
      expect(store.liveCalls).toEqual([]);
    });

    it("drops calls the server no longer lists and releases their media", async () => {
      const store = await holding(active("c1"));
      store.apply(ringingMe("stale", "cem"));
      api.live.mockResolvedValue({ calls: [ringingMe("fresh", "dan")] });

      await store.sync();

      expect(store.liveCalls.map((call) => call.id)).toEqual(["fresh"]);
      expect(store.localCallId).toBeNull();
      expect(session.disconnect).toHaveBeenCalled();
    });

    it("keeps what changed while the live list was loading", async () => {
      const store = useCallStore();
      store.apply(ringingMe("gone-meanwhile", "cem"));
      let answer: (value: { calls: CallView[] }) => void = () => undefined;
      api.live.mockReturnValue(new Promise((resolve) => (answer = resolve)));

      const syncing = store.sync();
      store.apply(ringingMe("arrived", "dan"));
      store.apply(endedCall("gone-meanwhile"));
      answer({ calls: [ringingMe("gone-meanwhile", "cem")] });
      await syncing;

      expect(store.liveCalls.map((call) => call.id)).toEqual(["arrived"]);
    });
  });

  describe("joining", () => {
    it("asks for the microphone before the server, and sends nothing when denied", async () => {
      const store = useCallStore();
      store.apply(ringingMe());
      media.requestMicrophone.mockRejectedValue(new Error("denied"));

      await expect(store.accept("in")).rejects.toThrow("denied");
      await expect(store.start("room-x")).rejects.toThrow("denied");

      expect(api.accept).not.toHaveBeenCalled();
      expect(api.start).not.toHaveBeenCalled();
      expect(store.incoming?.id).toBe("in");
    });

    it("releases the microphone when the server rejects", async () => {
      const store = useCallStore();
      api.start.mockRejectedValue(new Error("CALL_IN_PROGRESS"));

      await expect(store.start("room-x")).rejects.toThrow("CALL_IN_PROGRESS");

      expect(microphone.release).toHaveBeenCalled();
      expect(media.connectCallMedia).not.toHaveBeenCalled();
    });

    it("connects with the returned connection", async () => {
      const store = await holding(active("c1"));

      expect(media.connectCallMedia).toHaveBeenCalledWith(
        connection,
        microphone,
        expect.any(Function),
      );
      expect(store.localCallId).toBe("c1");
    });

    it("does not connect a call that ended before the response arrived", async () => {
      const store = useCallStore();
      const declined = { ...endedCall("out"), outcome: "DECLINED" as const };
      api.start.mockImplementation(() => {
        store.apply(declined);
        return Promise.resolve({ call: outgoing(), connection });
      });

      await store.start("room-out");

      expect(media.connectCallMedia).not.toHaveBeenCalled();
      expect(microphone.release).toHaveBeenCalled();
      expect(store.lastEnded).toEqual(declined);
      expect(store.phase).toBe("idle");
    });

    it("discards a connection that finished after the call ended", async () => {
      const store = useCallStore();
      media.connectCallMedia.mockImplementation(() => {
        store.apply(endedCall("c1"));
        return Promise.resolve(session);
      });

      await holding(active("c1"));

      expect(session.disconnect).toHaveBeenCalled();
      expect(store.phase).toBe("idle");
    });

    it("ends the call when its audio cannot connect", async () => {
      media.connectCallMedia.mockRejectedValue(new Error("ice failed"));
      api.hangUp.mockResolvedValue(endedCall("c1"));

      await expect(holding(active("c1"))).rejects.toThrow("ice failed");

      expect(api.hangUp).toHaveBeenCalledWith("c1");
      expect(useCallStore().phase).toBe("idle");
    });

    it("hangs up when the media connection drops on its own", async () => {
      const store = await holding(active("c1"));
      api.hangUp.mockResolvedValue(endedCall("c1"));
      const [, , onDropped] = media.connectCallMedia.mock.calls[0] as [
        unknown,
        unknown,
        () => void,
      ];

      onDropped();
      await flushPromises();

      expect(api.hangUp).toHaveBeenCalledWith("c1");
      expect(store.phase).toBe("idle");
    });

    it("switches calls on end-and-accept without reporting the old one as ended", async () => {
      const store = await holding(active("c1"));
      store.apply(ringingMe("c2", "cem"));
      api.accept.mockImplementation(() => {
        store.apply(endedCall("c1"));
        return Promise.resolve({ call: active("c2", "cem"), connection });
      });

      await store.accept("c2", { endActive: true });

      expect(api.accept).toHaveBeenLastCalledWith("c2", { endActive: true });
      expect(store.localCallId).toBe("c2");
      expect(store.lastEnded).toBeNull();
      expect(session.disconnect).toHaveBeenCalledTimes(1);
    });
  });

  describe("switching calls", () => {
    it("never prompts again for the call being switched to", async () => {
      const store = await holding(active("c1"));
      store.apply(ringingMe("c2", "cem"));
      const seen: unknown[] = [];
      api.accept.mockImplementation(() => {
        // The server announces the old call's end before it answers the accept.
        store.apply(endedCall("c1"));
        seen.push(store.incoming);
        return Promise.resolve({ call: active("c2", "cem"), connection });
      });

      await store.accept("c2", { endActive: true });

      expect(seen).toEqual([null]);
      expect(store.incoming).toBeNull();
    });

    it("prompts again if the switch fails after the old call ended", async () => {
      const store = await holding(active("c1"));
      store.apply(ringingMe("c2", "cem"));
      api.accept.mockImplementation(() => {
        store.apply(endedCall("c1"));
        return Promise.reject(new Error("offline"));
      });

      await expect(store.accept("c2", { endActive: true })).rejects.toThrow("offline");

      expect(store.incoming?.id).toBe("c2");
    });
  });

  describe("leaving the page", () => {
    function asksToConfirm(): boolean {
      const event = new Event("beforeunload", { cancelable: true });
      globalThis.dispatchEvent(event);
      return event.defaultPrevented;
    }

    afterEach(() => {
      useCallStore().reset();
    });

    it("does not ask without a call held by this tab", () => {
      const store = useCallStore();
      expect(asksToConfirm()).toBe(false);

      store.apply(ringingMe());
      store.apply(active("elsewhere", "cem"));

      expect(asksToConfirm()).toBe(false);
    });

    it("asks while holding a call, and asking changes nothing", async () => {
      const store = await holding(active("c1"));

      expect(asksToConfirm()).toBe(true);

      expect(store.localCallId).toBe("c1");
      expect(session.disconnect).not.toHaveBeenCalled();
      expect(api.hangUp).not.toHaveBeenCalled();
    });

    it("asks while an outgoing call rings", async () => {
      const store = useCallStore();
      api.start.mockResolvedValue({ call: outgoing(), connection });

      await store.start("room-out");

      expect(asksToConfirm()).toBe(true);
    });

    it.each([
      ["the other side ends it", () => useCallStore().apply(endedCall("c1"))],
      ["the page unloads", () => useCallStore().leaveForUnload()],
    ])("stops asking once %s", async (_label, end) => {
      await holding(active("c1"));

      end();

      expect(asksToConfirm()).toBe(false);
    });
  });

  describe("during a call", () => {
    it("releases the media and records the call when the other side ends it", async () => {
      const store = await holding(active("c1"));

      store.apply(endedCall("c1"));

      expect(store.phase).toBe("idle");
      expect(session.disconnect).toHaveBeenCalled();
      expect(store.lastEnded?.id).toBe("c1");
      store.dismissEnded();
      expect(store.lastEnded).toBeNull();
    });

    it("releases the media immediately on hang up, without a remote-end notice", async () => {
      const store = await holding(active("c1"));
      api.hangUp.mockResolvedValue(endedCall("c1"));

      await store.hangUp("c1");

      expect(session.disconnect).toHaveBeenCalled();
      expect(store.liveCalls).toEqual([]);
      expect(store.lastEnded).toBeNull();
    });

    it("toggles mute on the media and resets it for the next call", async () => {
      const store = await holding(active("c1"));

      await store.toggleMute();
      expect(store.muted).toBe(true);
      expect(session.setMuted).toHaveBeenLastCalledWith(true);

      store.apply(endedCall("c1"));
      expect(store.muted).toBe(false);
    });

    it("declines without touching the microphone", async () => {
      const store = useCallStore();
      store.apply(ringingMe());
      api.decline.mockResolvedValue(endedCall("in"));

      await store.decline("in");

      expect(store.incoming).toBeNull();
      expect(media.requestMicrophone).not.toHaveBeenCalled();
    });

    it("drops its media for a page unload and names the call it held", async () => {
      const store = await holding(active("c1"));

      expect(store.leaveForUnload()).toBe("c1");
      expect(session.disconnect).toHaveBeenCalled();
      expect(api.hangUp).not.toHaveBeenCalled();
      expect(store.leaveForUnload()).toBeNull();
    });

    it("forgets everything on reset", async () => {
      const store = await holding(active("c1"));

      store.reset();

      expect(store.liveCalls).toEqual([]);
      expect(store.phase).toBe("idle");
      expect(session.disconnect).toHaveBeenCalled();
    });
  });
});
