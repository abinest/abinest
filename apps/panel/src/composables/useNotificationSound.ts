import {
  type Directory,
  NOTIFICATION_PREFERENCE_KEYS,
  type Room,
  type UserPreferences,
  defaultUserPreferences,
} from "@abinest/contracts";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import { onRealtimeEvent } from "@/composables/useRealtimeSocket";
import {
  createSoundScheduler,
  isForegroundRoom,
  NOTIFICATION_SOUND_CHANNEL,
  preloadSoundPaths,
  soundCandidate,
} from "@/lib/notification-sound";
import { findDirectoryRoom } from "@/lib/room-mute";
import { isRoomRouteName } from "@/router";
import { useAuthStore } from "@/stores/auth.store";

function preferencesOf(value: UserPreferences | undefined): UserPreferences {
  return value ?? defaultUserPreferences;
}

/**
 * Plays at most one notification sound per coalesce window from live unread events.
 * Inbox polls and join notifications never reach this listener.
 */
export function useNotificationSound(): void {
  const auth = useAuthStore();
  const queryClient = useQueryClient();
  const route = useRoute();
  const preferencesQuery = useQuery({
    queryKey: queryKeys.preferences,
    queryFn: () => preferencesApi.get(),
    enabled: computed(() => auth.user != null),
  });
  const clips = new Map<string, HTMLAudioElement>();
  let unlocked = false;
  let directoryReady = false;
  let channel: BroadcastChannel | null = null;

  const scheduler = createSoundScheduler({
    play(kind) {
      if (!unlocked || typeof Audio === "undefined") {
        return;
      }
      const preferences = preferencesOf(preferencesQuery.data.value);
      const id =
        kind === "mention"
          ? preferences[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]
          : preferences[NOTIFICATION_PREFERENCE_KEYS.soundId];
      const audio = ensureClip(id);
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    },
    publish(message) {
      channel?.postMessage(message);
    },
  });

  function ensureClip(id: string): HTMLAudioElement {
    const path = `/sounds/${id}.mp3`;
    const existing = clips.get(path);
    if (existing) {
      return existing;
    }
    const audio = new Audio(path);
    audio.preload = "auto";
    clips.set(path, audio);
    return audio;
  }

  function syncPreload(): void {
    if (typeof Audio === "undefined") {
      return;
    }
    const preferences = preferencesOf(preferencesQuery.data.value);
    const paths = new Set(
      preloadSoundPaths({
        notificationSoundId: preferences[NOTIFICATION_PREFERENCE_KEYS.soundId],
        mentionSoundId: preferences[NOTIFICATION_PREFERENCE_KEYS.mentionSoundId],
      }),
    );
    for (const [path, audio] of clips) {
      if (!paths.has(path)) {
        audio.pause();
        clips.delete(path);
      }
    }
    for (const path of paths) {
      const id = path.slice("/sounds/".length, -".mp3".length);
      ensureClip(id);
    }
  }

  function onPointerDown(): void {
    unlocked = true;
    window.removeEventListener("pointerdown", onPointerDown);
  }

  watch(
    () => preferencesQuery.data.value,
    () => {
      syncPreload();
    },
    { deep: true },
  );

  onMounted(() => {
    syncPreload();
    window.addEventListener("pointerdown", onPointerDown);
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(NOTIFICATION_SOUND_CHANNEL);
      channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data;
        if (
          typeof data === "object" &&
          data !== null &&
          "type" in data &&
          data.type === "cooldown" &&
          "until" in data &&
          typeof data.until === "number"
        ) {
          scheduler.receive({ type: "cooldown", until: data.until });
        }
      };
    }
    const cached = queryClient.getQueryState(queryKeys.directory);
    if (cached?.status === "success") {
      directoryReady = true;
    }
  });

  const stopCache = queryClient.getQueryCache().subscribe((event) => {
    const queryKey = event.query.queryKey as readonly unknown[];
    if (queryKey[0] !== queryKeys.directory[0]) {
      return;
    }
    if (event.query.state.status === "success") {
      directoryReady = true;
    }
  });

  const stopEvents = onRealtimeEvent((event) => {
    if (event.type !== "room.unread.updated") {
      return;
    }
    const directory = queryClient.getQueryData<Directory>(queryKeys.directory);
    const fromDirectory = directory ? findDirectoryRoom(directory, event.roomId) : null;
    const detail = queryClient.getQueryData<Room>(queryKeys.rooms.detail(event.roomId));
    const previous = fromDirectory?.unreadCount ?? detail?.unreadCount ?? 0;
    const mutedAt = fromDirectory?.mutedAt ?? detail?.mutedAt ?? null;
    const activeRoomId = isRoomRouteName(route.name) ? String(route.params.roomId) : null;
    const candidate = soundCandidate({
      mode: preferencesOf(preferencesQuery.data.value)[NOTIFICATION_PREFERENCE_KEYS.soundMode],
      mentioned: event.mentioned,
      muted: mutedAt != null,
      foreground: isForegroundRoom(
        activeRoomId,
        event.roomId,
        typeof document !== "undefined" && document.visibilityState === "visible",
      ),
      increased: event.unreadCount > previous,
      firstLoad: !directoryReady,
    });
    if (candidate) {
      scheduler.push(candidate);
    }
  });

  onUnmounted(() => {
    stopEvents();
    stopCache();
    window.removeEventListener("pointerdown", onPointerDown);
    channel?.close();
    channel = null;
  });
}
