import {
  type AcceptCallInput,
  type CallParticipant,
  type CallStatus,
  type CallView,
  type JoinCallInput,
  type StartCallResponse,
} from "@abinest/contracts";
import { defineStore } from "pinia";
import { computed, ref, shallowReactive, shallowRef, watch } from "vue";

import { callsApi } from "@/api/calls.api";
import {
  type CallAudioSettings,
  clearCallDevice,
  readCallAudioSettings,
  readCallDevice,
  writeCallAudioSettings,
  writeCallDevice,
} from "@/lib/call-devices";
import {
  type CallDeviceKind,
  type CallMediaSession,
  type CallMediaSignals,
  connectCallMedia,
  IDLE_CALL_SIGNALS,
  requestMicrophone,
} from "@/lib/call-media";
import { useAuthStore } from "@/stores/auth.store";

export type CallPhase = "idle" | "outgoing" | "in-call";

export type CallViewState =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "outgoing" | "live" | "ended"; call: CallView }
  | { kind: "joinable"; call: CallView; left: boolean }
  | { kind: "elsewhere"; call: CallView; reason: "ringing" | "other-device" };

const STATUS_RANK: Record<CallStatus, number> = { RINGING: 0, ACTIVE: 1, ENDED: 2 };

function isOutdated(view: CallView, known: CallView): boolean {
  return view.updatedAt < known.updatedAt || STATUS_RANK[view.status] < STATUS_RANK[known.status];
}

function confirmLeave(event: BeforeUnloadEvent): void {
  event.preventDefault();
  // Chromium before 119 only prompts when returnValue is set.
  event.returnValue = "";
}

export const useCallStore = defineStore("call", () => {
  const auth = useAuthStore();
  const calls = ref<Record<string, CallView>>({});
  /** The call this tab has media for. Other tabs and devices of the same user hold none. */
  const localCallId = ref<string | null>(null);
  const muted = ref(false);
  const signals = shallowRef<CallMediaSignals>(IDLE_CALL_SIGNALS);
  const devices = computed(() => signals.value.devices);
  const activeDevices = computed(() => signals.value.activeDevices);
  const canSelectSpeaker = computed(() => signals.value.canSelectSpeaker);
  const sharing = computed(() => signals.value.localSharing);
  const remoteScreen = computed(() => signals.value.remoteScreen);
  const shareReplacedBy = computed(() => signals.value.shareReplacedBy);
  const cameraOn = computed(() => signals.value.localCamera);
  const cameras = computed(() => signals.value.cameras);
  const processing = computed(() => signals.value.processing);
  const audioSettings = shallowRef<CallAudioSettings>(readCallAudioSettings());
  const audioSettingsChanging = ref(false);
  /** True from the microphone request until the audio is connected, or the attempt fails. */
  const joining = ref(false);
  const endingCallId = ref<string | null>(null);
  const switching = ref(false);
  /** The call this tab held when it was ended from somewhere else. */
  const lastEnded = ref<CallView | null>(null);

  // Events and HTTP responses arrive in any order, so an ended call must never come back.
  const ended = shallowReactive(new Map<string, CallView>());
  const endedCalls: ReadonlyMap<string, CallView> = ended;
  const synced = ref(false);
  const syncsInFlight = new Set<Set<string>>();
  let session: CallMediaSession | null = null;
  // Held per session: a start left over from an ended call settles late and must not block the next.
  let screenShareStarting: CallMediaSession | null = null;
  // Kept because the call view reports what it shows before the media has connected.
  let visibleCameras: ReadonlySet<string> = new Set<string>();
  const cameraChangingIn = shallowRef<CallMediaSession | null>(null);
  const cameraChanging = computed(() => cameraChangingIn.value !== null);

  // Listens only while holding media: an idle tab must stay eligible for the back-forward cache.
  watch(
    () => localCallId.value !== null,
    (holding) => {
      if (holding) {
        globalThis.addEventListener("beforeunload", confirmLeave);
      } else {
        globalThis.removeEventListener("beforeunload", confirmLeave);
      }
    },
    { flush: "sync" },
  );

  function participationOf(call: CallView): CallParticipant | undefined {
    return call.participants.find((item) => item.user.id === auth.user?.id);
  }

  function otherParticipantOf(call: CallView): CallParticipant | undefined {
    return call.participants.find((item) => item.user.id !== auth.user?.id);
  }

  const liveCalls = computed(() =>
    Object.values(calls.value).sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
  );
  const current = computed(() =>
    localCallId.value ? (calls.value[localCallId.value] ?? null) : null,
  );
  const phase = computed<CallPhase>(() => {
    const call = current.value;
    if (!call) {
      return "idle";
    }
    return call.status === "RINGING" && call.callerId === auth.user?.id ? "outgoing" : "in-call";
  });
  const ringingForMe = computed(() =>
    liveCalls.value.filter(
      (call) => call.id !== localCallId.value && participationOf(call)?.state === "RINGING",
    ),
  );
  // Mid-switch the old call ends before the new one is confirmed, which must not prompt again.
  const incoming = computed(() =>
    current.value || switching.value ? null : (ringingForMe.value[0] ?? null),
  );
  const waiting = computed(() => (current.value ? ringingForMe.value : []));
  /** True when the user has joined a call anywhere, not only in this tab. */
  const isBusy = computed(
    () =>
      current.value !== null ||
      liveCalls.value.some((call) => participationOf(call)?.state === "JOINED"),
  );

  function callInRoom(roomId: string): CallView | null {
    return liveCalls.value.find((call) => call.roomId === roomId) ?? null;
  }

  function viewOf(callId: string): CallViewState {
    const endedCall = ended.get(callId);
    if (endedCall) {
      return { kind: "ended", call: endedCall };
    }
    // Media is released before the server confirms, which must not read as held elsewhere.
    if (endingCallId.value === callId) {
      return { kind: "loading" };
    }
    const call = calls.value[callId];
    const state = call ? participationOf(call)?.state : undefined;
    if (call && localCallId.value === callId) {
      return { kind: call.status === "RINGING" ? "outgoing" : "live", call };
    }
    if (call && (state === "RINGING" || state === "JOINED")) {
      return { kind: "elsewhere", call, reason: state === "RINGING" ? "ringing" : "other-device" };
    }
    if (call?.roomKind === "GROUP") {
      return { kind: "joinable", call, left: state === "LEFT" };
    }
    return synced.value ? { kind: "missing" } : { kind: "loading" };
  }

  function releaseMedia(): void {
    const closing = session;
    session = null;
    localCallId.value = null;
    muted.value = false;
    signals.value = IDLE_CALL_SIGNALS;
    cameraChangingIn.value = null;
    void closing?.disconnect().catch(() => undefined);
  }

  function remove(callId: string): void {
    const { [callId]: _removed, ...rest } = calls.value;
    calls.value = rest;
  }

  function apply(view: CallView): void {
    for (const changed of syncsInFlight) {
      changed.add(view.id);
    }
    if (view.status === "ENDED") {
      ended.set(view.id, view);
      remove(view.id);
      if (localCallId.value === view.id) {
        lastEnded.value = view;
        releaseMedia();
      }
      return;
    }
    const known = calls.value[view.id];
    if (ended.has(view.id) || (known && isOutdated(view, known))) {
      return;
    }
    calls.value = { ...calls.value, [view.id]: view };
    // A group call goes on without a user who hung up elsewhere or was removed from the group.
    if (localCallId.value === view.id && participationOf(view)?.state !== "JOINED") {
      releaseMedia();
    }
  }

  /** Replaces the live calls with the server's list, keeping anything that changed meanwhile. */
  async function sync(): Promise<void> {
    const changed = new Set<string>();
    syncsInFlight.add(changed);
    try {
      const { calls: snapshot } = await callsApi.live();
      const present = new Set(snapshot.map((call) => call.id));
      for (const callId of Object.keys(calls.value)) {
        if (!present.has(callId) && !changed.has(callId)) {
          remove(callId);
          if (localCallId.value === callId) {
            releaseMedia();
          }
        }
      }
      for (const view of snapshot) {
        apply(view);
      }
      synced.value = true;
    } finally {
      syncsInFlight.delete(changed);
    }
  }

  async function hangUp(callId: string): Promise<void> {
    if (localCallId.value === callId) {
      endingCallId.value = callId;
      releaseMedia();
    }
    try {
      apply(await callsApi.hangUp(callId));
    } finally {
      if (endingCallId.value === callId) {
        endingCallId.value = null;
      }
    }
  }

  async function decline(callId: string): Promise<void> {
    apply(await callsApi.decline(callId));
  }

  async function hold(request: () => Promise<StartCallResponse>): Promise<void> {
    // A second click must not open a second microphone and connection.
    if (joining.value) {
      return;
    }
    joining.value = true;
    switching.value = current.value !== null;
    try {
      await connectTo(request);
    } finally {
      joining.value = false;
      switching.value = false;
    }
  }

  async function connectTo(request: () => Promise<StartCallResponse>): Promise<void> {
    // Asked first: a denied microphone must leave the call untouched on the server.
    const startedWith = audioSettings.value;
    const microphone = await requestMicrophone(
      readCallDevice("audioinput"),
      startedWith.noiseSuppression,
    );
    let response: StartCallResponse;
    try {
      response = await request();
    } catch (error) {
      microphone.release();
      throw error;
    }

    const callId = response.call.id;
    releaseMedia();
    lastEnded.value = null;
    apply(response.call);
    const alreadyEnded = ended.get(callId);
    if (alreadyEnded) {
      lastEnded.value = alreadyEnded;
      microphone.release();
      return;
    }
    // A newer update than the response can already have the user out of the call.
    const latest = calls.value[callId];
    if (latest && participationOf(latest)?.state !== "JOINED") {
      microphone.release();
      return;
    }
    localCallId.value = callId;

    let connected: CallMediaSession;
    try {
      connected = await connectCallMedia(
        response.connection,
        microphone,
        () => {
          if (localCallId.value === callId) {
            void hangUp(callId).catch(() => undefined);
          }
        },
        (next) => {
          if (localCallId.value !== callId) {
            return;
          }
          // Only a change counts: other updates must not undo a press that is still in flight.
          if (next.localMuted !== signals.value.localMuted) {
            muted.value = next.localMuted;
          }
          signals.value = next;
        },
        readCallDevice("audiooutput"),
        startedWith,
        { exclusiveShare: response.call.roomKind === "GROUP" },
      );
    } catch (error) {
      // Without audio the call is useless to both sides, so it is ended rather than left open.
      await hangUp(callId).catch(() => undefined);
      throw error;
    }
    if (localCallId.value !== callId) {
      await connected.disconnect();
      return;
    }
    session = connected;
    connected.setVisibleCameras(visibleCameras);
    if (muted.value) {
      await connected.setMuted(true);
    }
    // A choice made while connecting was only stored, so the media still runs the old one.
    if (audioSettings.value !== startedWith) {
      await connected.setAudioProcessing(audioSettings.value).catch(() => undefined);
    }
  }

  function start(roomId: string): Promise<void> {
    return hold(() => callsApi.start(roomId));
  }

  function accept(callId: string, input: AcceptCallInput = {}): Promise<void> {
    return hold(() => callsApi.accept(callId, input));
  }

  function join(callId: string, input: JoinCallInput = {}): Promise<void> {
    return hold(() => callsApi.join(callId, input));
  }

  async function toggleMute(): Promise<void> {
    const held = session;
    const wanted = !muted.value;
    muted.value = wanted;
    try {
      await held?.setMuted(wanted);
    } catch (error) {
      if (session === held) {
        muted.value = !wanted;
      }
      throw error;
    }
  }

  /** Stores the choice, so call it only for a device the user picked. */
  async function selectDevice(kind: CallDeviceKind, deviceId: string): Promise<void> {
    await session?.switchDevice(kind, deviceId);
    if (deviceId === "default") {
      clearCallDevice(kind);
    } else {
      writeCallDevice(kind, deviceId);
    }
  }

  /** Applies to the held call, if any, and stores the choice once it took effect. */
  async function updateAudioSettings(patch: Partial<CallAudioSettings>): Promise<void> {
    const held = session;
    if (held && processing.value === "unavailable") {
      return;
    }
    const previous = audioSettings.value;
    const next = { ...previous, ...patch };
    audioSettings.value = next;
    audioSettingsChanging.value = true;
    try {
      await held?.setAudioProcessing(next);
      writeCallAudioSettings(next);
    } catch (error) {
      if (audioSettings.value === next) {
        audioSettings.value = previous;
      }
      throw error;
    } finally {
      audioSettingsChanging.value = false;
    }
  }

  function readInputLevel(): number | null {
    return session?.readInputLevel() ?? null;
  }

  /** Nothing may be awaited before the session call: Safari requires it within the user action. */
  async function startScreenShare(): Promise<void> {
    const held = session;
    if (!held || screenShareStarting === held) {
      return;
    }
    screenShareStarting = held;
    try {
      await held.startScreenShare();
    } finally {
      if (screenShareStarting === held) {
        screenShareStarting = null;
      }
    }
  }

  async function stopScreenShare(): Promise<void> {
    await session?.stopScreenShare();
  }

  async function setCamera(on: boolean): Promise<void> {
    const held = session;
    if (!held || cameraChangingIn.value === held) {
      return;
    }
    cameraChangingIn.value = held;
    try {
      await held.setCamera(on);
    } finally {
      if (cameraChangingIn.value === held) {
        cameraChangingIn.value = null;
      }
    }
  }

  function setVisibleCameras(userIds: ReadonlySet<string>): void {
    visibleCameras = userIds;
    session?.setVisibleCameras(userIds);
  }

  function dismissEnded(): void {
    lastEnded.value = null;
  }

  function leaveForUnload(): string | null {
    const callId = localCallId.value;
    releaseMedia();
    return callId;
  }

  function reset(): void {
    releaseMedia();
    calls.value = {};
    lastEnded.value = null;
    ended.clear();
    synced.value = false;
  }

  return {
    calls,
    localCallId,
    muted,
    signals,
    devices,
    activeDevices,
    canSelectSpeaker,
    sharing,
    remoteScreen,
    shareReplacedBy,
    cameraOn,
    cameras,
    cameraChanging,
    processing,
    audioSettings,
    audioSettingsChanging,
    joining,
    lastEnded,
    endedCalls,
    synced,
    liveCalls,
    current,
    phase,
    incoming,
    waiting,
    isBusy,
    callInRoom,
    viewOf,
    participationOf,
    otherParticipantOf,
    apply,
    sync,
    start,
    accept,
    join,
    decline,
    hangUp,
    toggleMute,
    selectDevice,
    updateAudioSettings,
    readInputLevel,
    startScreenShare,
    stopScreenShare,
    setCamera,
    setVisibleCameras,
    dismissEnded,
    leaveForUnload,
    reset,
  };
});
