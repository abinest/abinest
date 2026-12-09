import {
  type Directory,
  type Message,
  type MessageListPage,
  type RealtimeEvent,
  type Room,
} from "@abinest/contracts";
import { type InfiniteData, type QueryClient, useQueryClient } from "@tanstack/vue-query";
import { onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import {
  onRealtimeConnect,
  onRealtimeEvent,
  subscribeRoom,
  unsubscribeRoom,
  useRealtimeSocket,
} from "@/composables/useRealtimeSocket";
import { patchDirectories } from "@/lib/directory-cache";
import { embedData } from "@/lib/embed-data-store";
import {
  patchReplyToForParent,
  prependConfirmedMessage,
  replaceConfirmedMessage,
} from "@/lib/message-cache";
import { pluginRealtime } from "@/lib/plugin-realtime";
import { applyRoomMute } from "@/lib/room-mute";
import { isRoomRouteName } from "@/router";
import { useOutboxStore } from "@/stores/outbox.store";

/** Apply a patched message to every message cache that may hold that id. */
export function applyMessageUpdated(queryClient: QueryClient, message: Message): void {
  const patchList = (key: readonly unknown[]): void => {
    queryClient.setQueryData<InfiniteData<MessageListPage, string | undefined>>(key, (current) => {
      const replaced = replaceConfirmedMessage(current, message);
      return patchReplyToForParent(replaced, message);
    });
  };

  patchList(queryKeys.rooms.messages(message.roomId));
  patchList(queryKeys.messages.older(message.roomId, message.id));
  patchList(queryKeys.messages.newer(message.roomId, message.id));
  if (message.parentId) {
    patchList(queryKeys.messages.replies(message.parentId));
  }
  queryClient.setQueryData<Message>(queryKeys.messages.detail(message.id), (current) =>
    current?.id === message.id ? message : current,
  );

  // Around windows keyed by another focus id may still hold this message.
  for (const query of queryClient.getQueriesData<InfiniteData<MessageListPage, string | undefined>>(
    {
      queryKey: ["messages", message.roomId],
    },
  )) {
    const [key, data] = query;
    if (!data) {
      continue;
    }
    const replaced = replaceConfirmedMessage(data, message);
    const next = patchReplyToForParent(replaced, message);
    if (next !== data) {
      queryClient.setQueryData(key, next);
    }
  }
}

export function applyDirectoryEvent(directory: Directory, event: RealtimeEvent): Directory {
  if (event.type !== "room.unread.updated" && event.type !== "room.read.updated") {
    return directory;
  }

  const unreadCount = event.unreadCount;
  const lastReadSequence = event.type === "room.read.updated" ? event.lastReadSequence : undefined;

  const patchRoom = <T extends { id: string; unreadCount: number; lastReadSequence: number }>(
    room: T,
  ): T => {
    if (room.id !== event.roomId) {
      return room;
    }
    return {
      ...room,
      unreadCount,
      ...(lastReadSequence !== undefined ? { lastReadSequence } : {}),
    };
  };

  return {
    ...directory,
    projects: directory.projects.map((project) => ({
      ...project,
      workspaces: project.workspaces.map((workspace) => ({
        ...workspace,
        rooms: workspace.rooms.map(patchRoom),
      })),
    })),
    directRooms: directory.directRooms.map(patchRoom),
  };
}

function routeActiveRoomId(route: ReturnType<typeof useRoute>): string | null {
  return isRoomRouteName(route.name) ? String(route.params.roomId) : null;
}

function isForegroundActiveRoom(route: ReturnType<typeof useRoute>, roomId: string): boolean {
  return (
    routeActiveRoomId(route) === roomId &&
    typeof document !== "undefined" &&
    document.visibilityState === "visible"
  );
}

function clearDirectoryUnread(
  queryClient: ReturnType<typeof useQueryClient>,
  roomId: string,
  lastReadSequence: number,
): void {
  patchDirectories(queryClient, (current) =>
    applyDirectoryEvent(current, {
      type: "room.read.updated",
      roomId,
      lastReadSequence,
      unreadCount: 0,
    }),
  );
}

/** Wires socket lifecycle, active-room subscribe, and TanStack cache reconciliation. */
export function useRealtimeRooms(): void {
  useRealtimeSocket();
  const queryClient = useQueryClient();
  const route = useRoute();
  const outbox = useOutboxStore();

  async function reconcileAfterConnect(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    const roomId = routeActiveRoomId(route);
    if (roomId) {
      await subscribeRoom(roomId);
      await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.messages(roomId) });
      await queryClient.invalidateQueries({ queryKey: ["messages"] });
    }
  }

  async function signalPluginsAfterConnect(): Promise<void> {
    const roomId = routeActiveRoomId(route);
    if (!roomId) {
      return;
    }
    const subscribed = await subscribeRoom(roomId);
    if (subscribed && routeActiveRoomId(route) === roomId) {
      pluginRealtime.notifyReconnect(roomId);
    }
  }

  function markForegroundRoomRead(roomId: string, throughSequence: number): void {
    clearDirectoryUnread(queryClient, roomId, throughSequence);
    void roomsApi
      .markRead(roomId, throughSequence)
      .then((room) => {
        if (routeActiveRoomId(route) !== roomId) {
          return;
        }
        queryClient.setQueryData(queryKeys.rooms.detail(roomId), room);
        clearDirectoryUnread(queryClient, room.id, room.lastReadSequence);
      })
      .catch(() => undefined);
  }

  let stopEvents: (() => void) | null = null;
  let stopConnect: (() => void) | null = null;

  onMounted(() => {
    embedData.open(routeActiveRoomId(route));
    stopEvents = onRealtimeEvent((event) => {
      if (event.type === "plugin.embed.updated") {
        embedData.apply(event);
        return;
      }

      if (event.type === "plugin.event") {
        pluginRealtime.dispatch(event);
        return;
      }

      if (event.type === "directory.changed") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.directory });
        const activeRoomId = routeActiveRoomId(route);
        if (activeRoomId) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.rooms.detail(activeRoomId),
            exact: true,
          });
        }
        return;
      }

      if (event.type === "room.mute.updated") {
        patchDirectories(queryClient, (current) =>
          applyRoomMute(current, event.roomId, event.mutedAt),
        );
        queryClient.setQueryData<Room>(queryKeys.rooms.detail(event.roomId), (current) =>
          current ? { ...current, mutedAt: event.mutedAt } : current,
        );
        return;
      }

      // Active foreground room must never surface a badge for live events.
      if (event.type === "room.unread.updated" && isForegroundActiveRoom(route, event.roomId)) {
        markForegroundRoomRead(event.roomId, event.lastMessageSequence);
        return;
      }

      if (event.type === "room.read.updated" || event.type === "room.unread.updated") {
        patchDirectories(queryClient, (current) => applyDirectoryEvent(current, event));
        return;
      }

      if (event.type === "message.updated") {
        applyMessageUpdated(queryClient, event.message);
        return;
      }

      if (event.type !== "message.created") {
        return;
      }

      const { message, threadId, threadLastActivityAt } = event;
      const foreground = isForegroundActiveRoom(route, event.roomId);

      if (threadId) {
        queryClient.setQueryData<InfiniteData<MessageListPage, string | undefined>>(
          queryKeys.messages.replies(threadId),
          (current) => prependConfirmedMessage(current, message),
        );

        queryClient.setQueryData<InfiniteData<MessageListPage>>(
          queryKeys.rooms.messages(event.roomId),
          (current) => {
            if (!current || !threadLastActivityAt) {
              return current;
            }
            const updated = current.pages.map((page) => ({
              ...page,
              data: page.data.map((row) =>
                row.id === threadId ? { ...row, lastActivityAt: threadLastActivityAt } : row,
              ),
            }));
            const roots = updated
              .flatMap((page) => page.data)
              .sort((a, b) => {
                const byActivity = b.lastActivityAt.localeCompare(a.lastActivityAt);
                return byActivity !== 0 ? byActivity : b.id.localeCompare(a.id);
              });
            return {
              ...current,
              pages: [{ data: roots, nextCursor: null, hasMore: false }],
            };
          },
        );
        if (foreground) {
          markForegroundRoomRead(event.roomId, message.sequence);
        }
        outbox.acceptCreated(event);
        return;
      }

      queryClient.setQueryData<InfiniteData<MessageListPage, string | undefined>>(
        queryKeys.rooms.messages(event.roomId),
        (current) => prependConfirmedMessage(current, message),
      );
      if (foreground) {
        markForegroundRoomRead(event.roomId, message.sequence);
      }
      outbox.acceptCreated(event);
    });

    void reconcileAfterConnect();
    stopConnect = onRealtimeConnect(() => {
      void signalPluginsAfterConnect();
    });
  });

  onUnmounted(() => {
    stopEvents?.();
    stopConnect?.();
  });

  watch(
    () => routeActiveRoomId(route),
    async (roomId, previous) => {
      embedData.open(roomId);
      if (previous) {
        await unsubscribeRoom(previous);
      }
      if (roomId) {
        await subscribeRoom(roomId);
      }
    },
  );
}

export function useActiveRoomMarkRead(roomId: () => string, highestSequence: () => number): void {
  const queryClient = useQueryClient();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSent = 0;
  let lastRoomId = "";

  function schedule(sequence: number): void {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    if (sequence <= lastSent) {
      return;
    }
    if (timer) {
      clearTimeout(timer);
    }
    const targetRoomId = roomId();
    if (!targetRoomId || sequence <= 0) {
      return;
    }
    timer = setTimeout(() => {
      void roomsApi
        .markRead(targetRoomId, sequence)
        .then((room) => {
          // Ignore stale responses after navigating away.
          if (roomId() !== targetRoomId) {
            return;
          }
          lastSent = Math.max(lastSent, room.lastReadSequence);
          queryClient.setQueryData(queryKeys.rooms.detail(targetRoomId), room);
          patchDirectories(queryClient, (current) =>
            applyDirectoryEvent(current, {
              type: "room.read.updated",
              roomId: room.id,
              lastReadSequence: room.lastReadSequence,
              unreadCount: room.unreadCount,
            }),
          );
        })
        .catch(() => undefined);
    }, 400);
  }

  // immediate: cached message lists already have a sequence on first render,
  // so a change-only watch would never mark the room read.
  watch(
    [() => roomId(), () => highestSequence()],
    ([id, sequence]) => {
      if (id !== lastRoomId) {
        lastRoomId = id;
        lastSent = 0;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      }
      if (sequence > 0) {
        schedule(sequence);
      }
    },
    { immediate: true },
  );

  // Hidden-tab arrivals skip mark-read; flush when the tab becomes visible again.
  function onVisibilityChange(): void {
    if (document.visibilityState !== "visible") {
      return;
    }
    const id = roomId();
    if (!id) {
      return;
    }
    const cachedRoom = queryClient.getQueryData<Room>(queryKeys.rooms.detail(id));
    const sequence = Math.max(highestSequence(), cachedRoom?.lastMessageSequence ?? 0);
    if (sequence > 0) {
      schedule(sequence);
    }
    // Body-less mark-read advances through the server's latest sequence so a
    // badge earned while this tab was hidden clears even if local cache lags.
    void roomsApi
      .markRead(id)
      .then((room) => {
        if (roomId() !== id || document.visibilityState !== "visible") {
          return;
        }
        lastSent = Math.max(lastSent, room.lastReadSequence);
        queryClient.setQueryData(queryKeys.rooms.detail(id), room);
        patchDirectories(queryClient, (current) =>
          applyDirectoryEvent(current, {
            type: "room.read.updated",
            roomId: room.id,
            lastReadSequence: room.lastReadSequence,
            unreadCount: room.unreadCount,
          }),
        );
      })
      .catch(() => undefined);
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  onUnmounted(() => {
    if (timer) {
      clearTimeout(timer);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  });
}
