import { type DisplayedPresence, presenceWatchAckSchema } from "@abinest/contracts";
import { computed, onUnmounted, reactive, watch, type Ref } from "vue";

import { getRealtimeSocket, onRealtimeEvent, onRealtimeConnect } from "./useRealtimeSocket";

import {
  applyPresenceSnapshot,
  capPresenceWatchIds,
  readPresenceStatus,
  unionPresenceIds,
} from "@/lib/presence-coordinator";
import { useAuthStore } from "@/stores/auth.store";

const statusByUserId = reactive<Record<string, DisplayedPresence>>({});
const surfaces = new Map<symbol, string[]>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let watchGeneration = 0;
let bootstrapped = false;

function ensureBootstrap(): void {
  if (bootstrapped) {
    return;
  }
  bootstrapped = true;

  onRealtimeEvent((event) => {
    if (event.type === "presence.updated") {
      statusByUserId[event.userId] = event.status;
      return;
    }
    if (event.type === "presence.self.updated") {
      const auth = useAuthStore();
      if (auth.user) {
        auth.setUser({ ...auth.user, availability: event.availability });
      }
    }
  });

  onRealtimeConnect(() => {
    void flushPresenceWatch();
  });
}

function scheduleFlush(): void {
  ensureBootstrap();
  if (flushTimer) {
    clearTimeout(flushTimer);
  }
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushPresenceWatch();
  }, 0);
}

async function flushPresenceWatch(): Promise<void> {
  ensureBootstrap();
  const socket = getRealtimeSocket();
  if (!socket?.connected) {
    return;
  }

  const ids = capPresenceWatchIds(unionPresenceIds(surfaces.values()));
  const generation = ++watchGeneration;
  const response: unknown = await socket.emitWithAck("presence.watch", { userIds: ids });
  if (generation !== watchGeneration) {
    return;
  }

  const ack = presenceWatchAckSchema.safeParse(response);
  if (!ack.success) {
    return;
  }

  const next = applyPresenceSnapshot(statusByUserId, ids, ack.data.statuses);
  for (const key of Object.keys(statusByUserId)) {
    delete statusByUserId[key];
  }
  Object.assign(statusByUserId, next);
}

/** Register a set of visible user ids; returns an unregister function. */
export function registerPresenceIds(ids: readonly string[]): () => void {
  ensureBootstrap();
  const key = Symbol();
  surfaces.set(
    key,
    ids.filter((id) => id.length > 0),
  );
  scheduleFlush();
  return () => {
    surfaces.delete(key);
    scheduleFlush();
  };
}

/** Keep a reactive list of user ids in the unioned watch set for the component lifetime. */
export function usePresenceIds(ids: Ref<readonly string[]>): void {
  ensureBootstrap();
  const key = Symbol();
  watch(
    ids,
    (next) => {
      surfaces.set(
        key,
        next.filter((id) => id.length > 0),
      );
      scheduleFlush();
    },
    { immediate: true },
  );
  onUnmounted(() => {
    surfaces.delete(key);
    scheduleFlush();
  });
}

/** Reactive public status for a watched user (defaults to OFFLINE). */
export function usePresenceStatus(
  userId: Ref<string | null | undefined> | string | null | undefined,
) {
  ensureBootstrap();
  return computed(() => {
    const id = typeof userId === "object" && userId && "value" in userId ? userId.value : userId;
    return readPresenceStatus(statusByUserId, id);
  });
}

/** Test seam: clear module state between unit tests if needed. */
export function __resetPresenceWatchForTests(): void {
  for (const key of Object.keys(statusByUserId)) {
    delete statusByUserId[key];
  }
  surfaces.clear();
  watchGeneration = 0;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}
