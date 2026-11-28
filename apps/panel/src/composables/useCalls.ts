import { onMounted, onUnmounted, watch } from "vue";
import { useRouter } from "vue-router";

import { onRealtimeConnect, onRealtimeEvent } from "@/composables/useRealtimeSocket";
import { playWaitingTone, startRingtone, stopRingtone } from "@/lib/call-sounds";
import { useAuthStore } from "@/stores/auth.store";
import { useCallStore } from "@/stores/call.store";

// Per tab on purpose: only the tab that unloaded with a call's audio may hang that call up.
export const UNLOADED_CALL_KEY = "abinest.calls.unloaded";

function readUnloadedCall(): string | null {
  try {
    return sessionStorage.getItem(UNLOADED_CALL_KEY);
  } catch {
    return null;
  }
}

function writeUnloadedCall(callId: string | null): void {
  try {
    if (callId) {
      sessionStorage.setItem(UNLOADED_CALL_KEY, callId);
    } else {
      sessionStorage.removeItem(UNLOADED_CALL_KEY);
    }
  } catch {
    // Without storage the media server's report still ends the call.
  }
}

/** Keeps the call store in step with the server. Mount once in the signed-in shell. */
export function useCalls(): void {
  const auth = useAuthStore();
  const calls = useCallStore();
  const router = useRouter();

  async function endCallLeftByUnload(): Promise<void> {
    const callId = readUnloadedCall();
    if (!callId) {
      return;
    }
    const call = calls.calls[callId];
    if (call && calls.participationOf(call)?.state === "JOINED" && calls.localCallId !== callId) {
      await calls.hangUp(callId);
    }
    writeUnloadedCall(null);
  }

  async function reconcile(): Promise<void> {
    try {
      await calls.sync();
      await endCallLeftByUnload();
    } catch {
      // The next connect retries; an unloaded call stays recorded until it is handled.
    }
  }

  function onPageHide(): void {
    const callId = calls.leaveForUnload();
    if (callId) {
      writeUnloadedCall(callId);
    }
  }

  // A page restored from the back-forward cache never reloaded, so nothing else reconciles it.
  function onPageShow(event: PageTransitionEvent): void {
    if (event.persisted) {
      void reconcile();
    }
  }

  const unsubscribers = [
    onRealtimeEvent((event) => {
      if (event.type === "call.updated") {
        calls.apply(event.call);
      }
    }),
    onRealtimeConnect(() => void reconcile()),
  ];

  watch(
    () => auth.user?.id,
    (next, previous) => {
      if (previous && next !== previous) {
        calls.reset();
      }
    },
  );

  watch(
    () => calls.localCallId,
    (callId) => {
      const route = router.currentRoute.value;
      if (callId && !(route.name === "call" && route.params.callId === callId)) {
        void router.push({ name: "call", params: { callId } });
      }
    },
  );

  const doNotDisturb = () => auth.user?.availability === "DO_NOT_DISTURB";

  watch(
    () => calls.incoming !== null && !calls.joining && !doNotDisturb(),
    (ringing) => {
      if (ringing) {
        startRingtone();
      } else {
        stopRingtone();
      }
    },
    { immediate: true },
  );

  watch(
    () => calls.waiting.map((call) => call.id),
    (next, previous) => {
      if (!doNotDisturb() && next.some((id) => !previous.includes(id))) {
        playWaitingTone();
      }
    },
  );

  onMounted(() => {
    globalThis.addEventListener("pagehide", onPageHide);
    globalThis.addEventListener("pageshow", onPageShow);
    // The socket may have connected before this mounted.
    void reconcile();
  });

  onUnmounted(() => {
    stopRingtone();
    globalThis.removeEventListener("pagehide", onPageHide);
    globalThis.removeEventListener("pageshow", onPageShow);
    for (const unsubscribe of unsubscribers) {
      unsubscribe();
    }
    // Other layouts may replace the shell mid-call, so only signing out ends the local media.
    if (!auth.user) {
      calls.reset();
    }
  });
}
