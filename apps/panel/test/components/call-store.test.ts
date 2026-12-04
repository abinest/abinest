import { type CallParticipantState, type CallStatus, type CallView } from "@abinest/contracts";
import { flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed } from "vue";

import { type CallMediaSignals, IDLE_CALL_SIGNALS } from "@/lib/call-media";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

const api = vi.hoisted(() => ({
  live: vi.fn(),
  start: vi.fn(),
  accept: vi.fn(),
  join: vi.fn(),
  decline: vi.fn(),
  hangUp: vi.fn(),
}));
const media = vi.hoisted(() => ({ requestMicrophone: vi.fn(), connectCallMedia: vi.fn() }));

vi.mock("@/api/calls.api", () => ({ callsApi: api }));
vi.mock("@/lib/call-media", async (original) => ({
  ...(await original<object>()),
  ...media,
}));

const stamp = "2026-05-01T10:00:00.000Z";
const connection = { token: "jwt" };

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
    roomKind: "PRIVATE",
    status,
    outcome: status === "ENDED" ? "COMPLETED" : null,
    callerId: Object.keys(states)[0]!,
    ringExpiresAt: stamp,
    answeredAt: null,
    endedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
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
const later = "2026-05-01T10:00:05.000Z";
const group = (
  states: Record<string, CallParticipantState>,
  updatedAt = stamp,
  status: CallStatus = "ACTIVE",
) => view("g", status, states, { roomKind: "GROUP", updatedAt });
const groupJoined = (updatedAt = stamp) => group({ bora: "JOINED", me: "JOINED" }, updatedAt);
const groupLeft = (updatedAt = later) => group({ bora: "JOINED", me: "LEFT" }, updatedAt);

describe("call store", () => {
  let microphone: { track: object; release: ReturnType<typeof vi.fn> };
  let session: Record<
    | "setMuted"
    | "switchDevice"
    | "startScreenShare"
    | "stopScreenShare"
    | "setCamera"
    | "setVisibleCameras"
    | "setAudioProcessing"
    | "readInputLevel"
    | "disconnect",
    ReturnType<typeof vi.fn>
  >;

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    setActivePinia(createPinia());
    useAuthStore().setUser({ id: "me" } as never);
    microphone = { track: {}, release: vi.fn() };
    session = {
      setMuted: vi.fn().mockResolvedValue(undefined),
      switchDevice: vi.fn().mockResolvedValue(undefined),
      startScreenShare: vi.fn().mockResolvedValue(undefined),
      stopScreenShare: vi.fn().mockResolvedValue(undefined),
      setCamera: vi.fn().mockResolvedValue(undefined),
      setVisibleCameras: vi.fn(),
      setAudioProcessing: vi.fn().mockResolvedValue(undefined),
      readInputLevel: vi.fn().mockReturnValue(null),
      disconnect: vi.fn().mockResolvedValue(undefined),
    };
    media.requestMicrophone.mockResolvedValue(microphone);
    media.connectCallMedia.mockResolvedValue(session);
  });

  function signalsListener(connectIndex: number): (signals: CallMediaSignals) => void {
    const [, , , onSignals] = media.connectCallMedia.mock.calls[connectIndex] as [
      unknown,
      unknown,
      unknown,
      (signals: CallMediaSignals) => void,
    ];
    return onSignals;
  }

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

  describe("group calls", () => {
    it("drops an update older than the one it knows", () => {
      const store = useCallStore();
      store.apply(groupLeft());

      store.apply(groupJoined());

      expect(store.calls.g).toEqual(groupLeft());

      const sameTime = group({ bora: "LEFT", me: "LEFT", cem: "JOINED" }, later);
      store.apply(sameTime);
      expect(store.calls.g).toEqual(sameTime);
    });

    it("releases the media without hanging up once the user is out of the held call", async () => {
      const store = await holding(groupJoined());

      store.apply(groupLeft());

      expect(session.disconnect).toHaveBeenCalled();
      expect(store.localCallId).toBeNull();
      expect(store.lastEnded).toBeNull();
      expect(api.hangUp).not.toHaveBeenCalled();
      expect(store.viewOf("g")).toEqual({ kind: "joinable", call: groupLeft(), left: true });
    });

    it("keeps the media when the update saying the user left is out of date", async () => {
      const store = await holding(groupJoined(later));

      store.apply(groupLeft(stamp));

      expect(session.disconnect).not.toHaveBeenCalled();
      expect(store.localCallId).toBe("g");
    });

    it("keeps the media while others come and go", async () => {
      const store = await holding(groupJoined());

      store.apply(group({ bora: "LEFT", me: "JOINED", cem: "JOINED" }, later));

      expect(session.disconnect).not.toHaveBeenCalled();
      expect(store.localCallId).toBe("g");
    });

    it("offers to rejoin after hanging up a call that goes on", async () => {
      const store = await holding(groupJoined());
      api.hangUp.mockResolvedValue(groupLeft());

      await store.hangUp("g");

      expect(store.viewOf("g")).toEqual({ kind: "joinable", call: groupLeft(), left: true });
    });

    it.each<[string, Record<string, CallParticipantState>, boolean]>([
      ["left", { bora: "JOINED", me: "LEFT" }, true],
      ["declined", { bora: "JOINED", me: "DECLINED" }, false],
      ["missed", { bora: "JOINED", me: "MISSED" }, false],
      ["was never rung", { bora: "JOINED" }, false],
    ])("is joinable for a user who %s", (_case, states, left) => {
      const store = useCallStore();

      store.apply(group(states));

      expect(store.viewOf("g")).toEqual({ kind: "joinable", call: group(states), left });
      expect(store.incoming).toBeNull();
      expect(store.isBusy).toBe(false);
    });

    it("joins after the microphone and holds the call", async () => {
      const store = useCallStore();
      store.apply(groupLeft(stamp));
      api.join.mockResolvedValue({ call: groupJoined(later), connection });

      await store.join("g", { endActive: true });

      expect(api.join).toHaveBeenCalledWith("g", { endActive: true });
      expect(media.requestMicrophone.mock.invocationCallOrder[0]).toBeLessThan(
        api.join.mock.invocationCallOrder[0]!,
      );
      expect(media.connectCallMedia).toHaveBeenCalledTimes(1);
      expect(store.localCallId).toBe("g");
      expect(store.viewOf("g")).toMatchObject({ kind: "live" });
    });

    it("does not connect when a newer update already has the user out", async () => {
      const store = useCallStore();
      store.apply(groupLeft());
      api.join.mockResolvedValue({ call: groupJoined(), connection });

      await store.join("g");

      expect(microphone.release).toHaveBeenCalled();
      expect(media.connectCallMedia).not.toHaveBeenCalled();
      expect(store.localCallId).toBeNull();
    });
  });

  describe("loading and ended calls", () => {
    it("is synced only after the live calls load successfully", async () => {
      const store = useCallStore();
      expect(store.synced).toBe(false);

      api.live.mockRejectedValueOnce(new Error("offline"));
      await expect(store.sync()).rejects.toThrow("offline");
      expect(store.synced).toBe(false);

      api.live.mockResolvedValueOnce({ calls: [] });
      await store.sync();
      expect(store.synced).toBe(true);
    });

    it("keeps every call it has seen end, held or not", async () => {
      const store = await holding(active("c1"));
      const seenEnd = computed(() => store.endedCalls.has("c2"));
      expect(seenEnd.value).toBe(false);
      store.apply(ringingMe("c2", "cem"));

      store.apply(endedCall("c1"));
      store.apply(endedCall("c2"));
      store.dismissEnded();

      expect([...store.endedCalls.keys()]).toEqual(["c1", "c2"]);
      expect(seenEnd.value).toBe(true);
      expect(store.endedCalls.get("c1")?.status).toBe("ENDED");
    });

    it("forgets ended calls and the loaded state on reset", async () => {
      const store = useCallStore();
      api.live.mockResolvedValueOnce({ calls: [] });
      await store.sync();
      store.apply(endedCall("c1"));

      store.reset();

      expect(store.endedCalls.size).toBe(0);
      expect(store.synced).toBe(false);
    });
  });

  describe("call view state", () => {
    async function synced() {
      const store = useCallStore();
      api.live.mockResolvedValueOnce({ calls: [] });
      await store.sync();
      return store;
    }

    it("is loading for an unknown call until the live calls load, then missing", async () => {
      const store = useCallStore();
      expect(store.viewOf("x")).toEqual({ kind: "loading" });

      api.live.mockResolvedValueOnce({ calls: [] });
      await store.sync();

      expect(store.viewOf("x")).toEqual({ kind: "missing" });
    });

    it("is outgoing while the call this tab started rings, and live once answered", async () => {
      const store = await synced();
      api.start.mockResolvedValueOnce({ call: outgoing("c1"), connection });
      await store.start("room-c1");
      expect(store.viewOf("c1")).toMatchObject({ kind: "outgoing", call: { id: "c1" } });

      store.apply(active("c1"));

      expect(store.viewOf("c1")).toMatchObject({ kind: "live", call: { id: "c1" } });
    });

    it("is live for a call this tab accepted", async () => {
      await holding(active("c1"));

      expect(useCallStore().viewOf("c1").kind).toBe("live");
    });

    it("is elsewhere for a call joined on another tab or device", async () => {
      const store = await synced();
      store.apply(active("c1"));

      expect(store.viewOf("c1")).toMatchObject({ kind: "elsewhere", reason: "other-device" });
    });

    it("is elsewhere for my own call ringing from another tab", async () => {
      const store = await synced();
      store.apply(outgoing("c1"));

      expect(store.viewOf("c1")).toMatchObject({ kind: "elsewhere", reason: "other-device" });
    });

    it("is elsewhere while a call rings for me", async () => {
      const store = await synced();
      store.apply(ringingMe("c1"));

      expect(store.viewOf("c1")).toMatchObject({ kind: "elsewhere", reason: "ringing" });
    });

    it("is ended for a call this tab saw end, even before the live calls load", async () => {
      const store = await holding(active("c1"));

      store.apply(endedCall("c1"));

      expect(store.synced).toBe(false);
      expect(store.viewOf("c1")).toMatchObject({ kind: "ended", call: { status: "ENDED" } });
    });

    it("is loading while this tab hangs up, and recovers if that fails", async () => {
      const store = await holding(active("c1"));
      let fail: (error: Error) => void = () => undefined;
      api.hangUp.mockReturnValue(new Promise((_resolve, reject) => (fail = reject)));

      const hangingUp = store.hangUp("c1");
      expect(store.viewOf("c1")).toEqual({ kind: "loading" });

      fail(new Error("offline"));
      await expect(hangingUp).rejects.toThrow("offline");

      expect(store.viewOf("c1")).toMatchObject({ kind: "elsewhere" });
    });

    it("is missing for a call I am not part of", async () => {
      const store = await synced();
      store.apply(view("c1", "ACTIVE", { ada: "JOINED", bora: "JOINED" }));

      expect(store.viewOf("c1")).toEqual({ kind: "missing" });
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
        expect.any(Function),
        undefined,
        { noiseSuppression: true, noiseGate: false, gateMode: "auto" },
        { exclusiveShare: false },
      );
      expect(media.requestMicrophone).toHaveBeenCalledWith(undefined, true);
      expect(store.localCallId).toBe("c1");
    });

    it("allows one share at a time in a group call", async () => {
      await holding({ ...active("c1"), roomKind: "GROUP" });

      expect(media.connectCallMedia.mock.lastCall![6]).toEqual({ exclusiveShare: true });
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

    it("uses the stored microphone and speaker", async () => {
      localStorage.setItem("abinest.call.audioinput", "headset");
      localStorage.setItem("abinest.call.audiooutput", "speakers");

      await holding(active("c1"));

      expect(media.requestMicrophone).toHaveBeenCalledWith("headset", true);
      expect(media.connectCallMedia.mock.lastCall![4]).toBe("speakers");
    });

    it("switches the device and stores the choice until System default", async () => {
      const store = await holding(active("c1"));

      await store.selectDevice("audioinput", "headset");
      expect(session.switchDevice).toHaveBeenLastCalledWith("audioinput", "headset");
      expect(localStorage.getItem("abinest.call.audioinput")).toBe("headset");

      await store.selectDevice("audioinput", "default");
      expect(session.switchDevice).toHaveBeenLastCalledWith("audioinput", "default");
      expect(localStorage.getItem("abinest.call.audioinput")).toBeNull();
    });

    it("does not store a device that fails to open", async () => {
      localStorage.setItem("abinest.call.audioinput", "built-in");
      const store = await holding(active("c1"));
      session.switchDevice.mockRejectedValue(new Error("busy"));

      await expect(store.selectDevice("audioinput", "headset")).rejects.toThrow("busy");

      expect(localStorage.getItem("abinest.call.audioinput")).toBe("built-in");
    });

    it("never stores a device the system moved to", async () => {
      const store = await holding(active("c1"));

      signalsListener(0)({ ...IDLE_CALL_SIGNALS, activeDevices: { audioinput: "built-in" } });

      expect(store.activeDevices).toEqual({ audioinput: "built-in" });
      expect(localStorage.length).toBe(0);
    });

    it("shows a mute made by the system", async () => {
      const store = await holding(active("c1"));
      const report = signalsListener(0);

      report({ ...IDLE_CALL_SIGNALS, localMuted: true });
      expect(store.muted).toBe(true);

      report({ ...IDLE_CALL_SIGNALS, localMuted: false });
      expect(store.muted).toBe(false);
    });

    it("keeps a press that other signals arrive during", async () => {
      const store = await holding(active("c1"));
      await store.toggleMute();

      signalsListener(0)({ ...IDLE_CALL_SIGNALS, speaking: new Set(["bora"]) });

      expect(store.muted).toBe(true);
    });

    it("stays muted when unmuting fails", async () => {
      const store = await holding(active("c1"));
      signalsListener(0)({ ...IDLE_CALL_SIGNALS, localMuted: true });
      session.setMuted.mockRejectedValue(new Error("no microphone"));

      await expect(store.toggleMute()).rejects.toThrow("no microphone");

      expect(store.muted).toBe(true);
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

    it("exposes the held call's media signals and resets them when the call ends", async () => {
      const store = await holding(active("c1"));
      const report = signalsListener(0);
      const signals = {
        ...IDLE_CALL_SIGNALS,
        speaking: new Set(["bora"]),
        quality: "poor" as const,
      };

      report(signals);
      expect(store.signals).toBe(signals);

      store.apply(endedCall("c1"));
      expect(store.signals).toBe(IDLE_CALL_SIGNALS);
    });

    it("ignores signals from a session it no longer holds", async () => {
      const store = await holding(active("c1"));
      const staleReport = signalsListener(0);
      store.apply(ringingMe("c2", "cem"));
      api.accept.mockResolvedValueOnce({ call: active("c2", "cem"), connection });
      await store.accept("c2", { endActive: true });

      staleReport({ ...IDLE_CALL_SIGNALS, reconnecting: true });

      expect(store.localCallId).toBe("c2");
      expect(store.signals).toBe(IDLE_CALL_SIGNALS);
    });

    it("resets the signals on a page unload", async () => {
      const store = await holding(active("c1"));
      signalsListener(0)({ ...IDLE_CALL_SIGNALS, reconnecting: true });

      store.leaveForUnload();

      expect(store.signals).toBe(IDLE_CALL_SIGNALS);
    });

    it("forgets everything on reset", async () => {
      const store = await holding(active("c1"));

      store.reset();

      expect(store.liveCalls).toEqual([]);
      expect(store.phase).toBe("idle");
      expect(session.disconnect).toHaveBeenCalled();
    });
  });

  describe("audio settings", () => {
    const KEY = "abinest.call.audioProcessing";
    const defaults = { noiseSuppression: true, noiseGate: false, gateMode: "auto" } as const;

    function stored() {
      const value = localStorage.getItem(KEY);
      return value === null ? null : (JSON.parse(value) as unknown);
    }

    it("starts the call with the stored settings", async () => {
      const settings = {
        noiseSuppression: false,
        noiseGate: true,
        gateMode: "manual",
        gateLevel: 64,
      } as const;
      localStorage.setItem(KEY, JSON.stringify(settings));

      await holding(active("c1"));

      expect(media.requestMicrophone).toHaveBeenCalledWith(undefined, false);
      expect(media.connectCallMedia.mock.lastCall![5]).toEqual(settings);
    });

    it("applies a change to the held call and stores it", async () => {
      const store = await holding(active("c1"));

      await store.updateAudioSettings({ noiseGate: true });

      expect(session.setAudioProcessing).toHaveBeenCalledWith({ ...defaults, noiseGate: true });
      expect(store.audioSettings).toEqual({ ...defaults, noiseGate: true });
      expect(stored()).toEqual({ ...defaults, noiseGate: true });
    });

    it("uses a stored change for the next call", async () => {
      const store = await holding(active("c1"));
      await store.updateAudioSettings({ gateMode: "manual", gateLevel: 20 });
      store.apply(endedCall("c1"));

      await holding(active("c2"));

      expect(media.connectCallMedia.mock.lastCall![5]).toEqual({
        ...defaults,
        gateMode: "manual",
        gateLevel: 20,
      });
    });

    it("restores the setting and stores nothing when the change fails", async () => {
      const store = await holding(active("c1"));
      session.setAudioProcessing.mockRejectedValue(new Error("busy"));

      await expect(store.updateAudioSettings({ noiseSuppression: false })).rejects.toThrow("busy");

      expect(store.audioSettings).toEqual(defaults);
      expect(stored()).toBeNull();
    });

    it("leaves mute as it was", async () => {
      const store = await holding(active("c1"));
      await store.toggleMute();

      await store.updateAudioSettings({ noiseSuppression: false });

      expect(store.muted).toBe(true);
      expect(session.setMuted).toHaveBeenCalledTimes(1);
    });

    it("is busy until the change settles", async () => {
      const store = await holding(active("c1"));
      let applied: () => void = () => undefined;
      session.setAudioProcessing.mockReturnValue(
        new Promise<void>((resolve) => {
          applied = resolve;
        }),
      );

      const changing = store.updateAudioSettings({ noiseGate: true });
      expect(store.audioSettingsChanging).toBe(true);

      applied();
      await changing;
      expect(store.audioSettingsChanging).toBe(false);
    });

    it("ignores a change once processing is unavailable in the call", async () => {
      const store = await holding(active("c1"));
      signalsListener(0)({ ...IDLE_CALL_SIGNALS, processing: "unavailable" });

      await store.updateAudioSettings({ noiseSuppression: false });

      expect(store.processing).toBe("unavailable");
      expect(session.setAudioProcessing).not.toHaveBeenCalled();
      expect(store.audioSettings).toEqual(defaults);
      expect(stored()).toBeNull();
    });

    it("applies a change made while the call was connecting", async () => {
      const store = useCallStore();
      let connected: (value: typeof session) => void = () => undefined;
      media.connectCallMedia.mockReturnValue(
        new Promise((resolve) => {
          connected = resolve;
        }),
      );
      api.accept.mockResolvedValueOnce({ call: active("c1"), connection });
      const accepting = store.accept("c1");
      await vi.waitFor(() => expect(media.connectCallMedia).toHaveBeenCalled());

      await store.updateAudioSettings({ noiseGate: true });
      connected(session);
      await accepting;

      expect(session.setAudioProcessing).toHaveBeenCalledWith({ ...defaults, noiseGate: true });
    });

    it("reads the input level of the held call only", async () => {
      const store = useCallStore();
      expect(store.readInputLevel()).toBeNull();

      await holding(active("c1"));
      session.readInputLevel.mockReturnValue(30);

      expect(store.readInputLevel()).toBe(30);
    });
  });

  describe("screen share", () => {
    function pending(): { promise: Promise<void>; resolve: () => void } {
      let resolve: () => void = () => undefined;
      const promise = new Promise<void>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    }

    it("starts the share before yielding, within the user action", async () => {
      const store = await holding(active("c1"));

      const starting = store.startScreenShare();

      expect(session.startScreenShare).toHaveBeenCalledTimes(1);
      await starting;
    });

    it("ignores a second start until the first settles", async () => {
      const store = await holding(active("c1"));
      const picker = pending();
      session.startScreenShare.mockReturnValueOnce(picker.promise);
      const first = store.startScreenShare();

      await store.startScreenShare();
      expect(session.startScreenShare).toHaveBeenCalledTimes(1);

      picker.resolve();
      await first;
      await store.startScreenShare();
      expect(session.startScreenShare).toHaveBeenCalledTimes(2);
    });

    it("lets a failed start be tried again", async () => {
      const store = await holding(active("c1"));
      session.startScreenShare.mockRejectedValueOnce(new Error("refused"));

      await expect(store.startScreenShare()).rejects.toThrow("refused");
      await store.startScreenShare();

      expect(session.startScreenShare).toHaveBeenCalledTimes(2);
    });

    it("lets a new call share while the ended call's start is still pending", async () => {
      const store = await holding(active("c1"));
      const stale = pending();
      const current = pending();
      session.startScreenShare
        .mockReturnValueOnce(stale.promise)
        .mockReturnValueOnce(current.promise);
      const first = store.startScreenShare();
      store.apply(endedCall("c1"));
      media.connectCallMedia.mockResolvedValue({ ...session });
      api.accept.mockResolvedValueOnce({ call: active("c2", "cem"), connection });
      await store.accept("c2");

      const second = store.startScreenShare();
      expect(session.startScreenShare).toHaveBeenCalledTimes(2);

      stale.resolve();
      await first;
      await store.startScreenShare();
      expect(session.startScreenShare).toHaveBeenCalledTimes(2);

      current.resolve();
      await second;
    });

    it("stops the share", async () => {
      const store = await holding(active("c1"));

      await store.stopScreenShare();

      expect(session.stopScreenShare).toHaveBeenCalledTimes(1);
    });

    it("does nothing without call media", async () => {
      const store = useCallStore();

      await store.startScreenShare();
      await store.stopScreenShare();

      expect(session.startScreenShare).not.toHaveBeenCalled();
      expect(session.stopScreenShare).not.toHaveBeenCalled();
    });

    it("exposes both shares and drops them when the call ends", async () => {
      const store = await holding(active("c1"));
      const remoteScreen = { userId: "bora", stream: {} as MediaStream };

      signalsListener(0)({ ...IDLE_CALL_SIGNALS, localSharing: true, remoteScreen });
      expect(store.sharing).toBe(true);
      expect(store.remoteScreen?.userId).toBe("bora");

      store.apply(endedCall("c1"));
      expect(store.sharing).toBe(false);
      expect(store.remoteScreen).toBeNull();
    });
  });

  describe("camera", () => {
    function pending(): { promise: Promise<void>; resolve: () => void } {
      let resolve: () => void = () => undefined;
      const promise = new Promise<void>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    }

    it.each([true, false])("forwards turning the camera on or off (%s)", async (on) => {
      const store = await holding(active("c1"));

      await store.setCamera(on);

      expect(session.setCamera).toHaveBeenCalledWith(on);
    });

    it("ignores a second press until the first change settles", async () => {
      const store = await holding(active("c1"));
      const change = pending();
      session.setCamera.mockReturnValueOnce(change.promise);
      const first = store.setCamera(true);

      expect(store.cameraChanging).toBe(true);
      await store.setCamera(false);
      expect(session.setCamera).toHaveBeenCalledTimes(1);

      change.resolve();
      await first;
      expect(store.cameraChanging).toBe(false);
    });

    it("passes the cameras on screen to the media", async () => {
      const store = await holding(active("c1"));

      store.setVisibleCameras(new Set(["bora"]));

      expect(session.setVisibleCameras).toHaveBeenLastCalledWith(new Set(["bora"]));
    });

    it("applies cameras reported before the media connected", async () => {
      useCallStore().setVisibleCameras(new Set(["bora"]));

      await holding(active("c1"));

      expect(session.setVisibleCameras).toHaveBeenCalledWith(new Set(["bora"]));
    });

    it("lets a failed change be tried again", async () => {
      const store = await holding(active("c1"));
      session.setCamera.mockRejectedValueOnce(new Error("refused"));

      await expect(store.setCamera(true)).rejects.toThrow("refused");
      expect(store.cameraChanging).toBe(false);
      await store.setCamera(true);

      expect(session.setCamera).toHaveBeenCalledTimes(2);
    });

    it("starts the call accepted with End & accept with the camera off", async () => {
      const store = await holding(active("c1"));
      const change = pending();
      session.setCamera.mockReturnValueOnce(change.promise);
      const first = store.setCamera(true);
      signalsListener(0)({
        ...IDLE_CALL_SIGNALS,
        localCamera: true,
        cameras: new Map([["me", {} as MediaStream]]),
      });
      expect(store.cameraOn).toBe(true);
      media.connectCallMedia.mockResolvedValue({ ...session });
      store.apply(ringingMe("c2", "cem"));
      api.accept.mockResolvedValueOnce({ call: active("c2", "cem"), connection });

      await store.accept("c2", { endActive: true });

      expect(store.cameraOn).toBe(false);
      expect(store.cameras.size).toBe(0);
      expect(store.cameraChanging).toBe(false);
      change.resolve();
      await first;
    });

    it("drops the camera when the call ends", async () => {
      const store = await holding(active("c1"));
      signalsListener(0)({
        ...IDLE_CALL_SIGNALS,
        localCamera: true,
        cameras: new Map([["me", {} as MediaStream]]),
      });

      store.apply(endedCall("c1"));

      expect(store.cameraOn).toBe(false);
      expect(store.cameras.size).toBe(0);
    });

    it("does nothing without call media", async () => {
      const store = useCallStore();

      await store.setCamera(true);

      expect(session.setCamera).not.toHaveBeenCalled();
      expect(store.cameraChanging).toBe(false);
    });
  });
});
