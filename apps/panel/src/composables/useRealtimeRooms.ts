import {
  type Directory,
  type Message,
  type MessageListPage,
  type RealtimeEvent,
  type Room,
} from "@app/contracts";
import { type InfiniteData, useQueryClient } from "@tanstack/vue-query";
import { onMounted, onUnmounted, watch } from "vue";
import { useRoute } from "vue-router";

import { queryKeys } from "@/api/query-keys";
import { roomsApi } from "@/api/rooms.api";
import {
  onRealtimeEvent,
  subscribeRoom,
  unsubscribeRoom,
  useRealtimeSocket,
} from "@/composables/useRealtimeSocket";

function upsertMessage(
  pages: MessageListPage[],
  message: Message,
  mode: "prepend" | "append",
): MessageListPage[] {
  if (pages.some((page) => page.data.some((row) => row.id === message.id))) {
    return pages;
  }
  if (pages.length === 0) {
    return [{ data: [message], nextCursor: null, hasMore: false }];
  }
  const [first, ...rest] = pages;
  if (!first) {
    return pages;
  }
  const data = mode === "prepend" ? [message, ...first.data] : [...first.data, message];
  return [{ ...first, data }, ...rest];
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
    privateRooms: directory.privateRooms.map(patchRoom),
    groupRooms: directory.groupRooms.map(patchRoom),
  };
}

function routeActiveRoomId(route: ReturnType<typeof useRoute>): string | null {
  return route.name === "rooms" ? String(route.params.roomId) : null;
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
  queryClient.setQueryData<Directory>(queryKeys.directory, (current) =>
    current
      ? applyDirectoryEvent(current, {
          type: "room.read.updated",
          roomId,
          lastReadSequence,
          unreadCount: 0,
        })
      : current,
  );
}

/** Wires socket lifecycle, active-room subscribe, and TanStack cache reconciliation. */
export function useRealtimeRooms(): void {
  useRealtimeSocket();
  const queryClient = useQueryClient();
  const route = useRoute();

  async function reconcileAfterConnect(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: queryKeys.directory });
    const roomId = routeActiveRoomId(route);
    if (roomId) {
      await subscribeRoom(roomId);
      await queryClient.invalidateQueries({ queryKey: queryKeys.rooms.messages(roomId) });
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

  onMounted(() => {
    stopEvents = onRealtimeEvent((event) => {
      if (event.type === "directory.changed") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.directory });
        return;
      }

      // Active foreground room must never surface a badge for live events.
      if (event.type === "room.unread.updated" && isForegroundActiveRoom(route, event.roomId)) {
        markForegroundRoomRead(event.roomId, event.lastMessageSequence);
        return;
      }

      if (event.type === "room.read.updated" || event.type === "room.unread.updated") {
        queryClient.setQueryData<Directory>(queryKeys.directory, (current) =>
          current ? applyDirectoryEvent(current, event) : current,
        );
        return;
      }

      if (event.type !== "message.created") {
        return;
      }

      const { message, threadId, threadLastActivityAt } = event;
      const foreground = isForegroundActiveRoom(route, event.roomId);

      if (threadId) {
        queryClient.setQueryData<InfiniteData<MessageListPage>>(
          queryKeys.messages.replies(threadId),
          (current) => {
            if (!current) {
              return current;
            }
            return { ...current, pages: upsertMessage(current.pages, message, "prepend") };
          },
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
        return;
      }

      queryClient.setQueryData<InfiniteData<MessageListPage>>(
        queryKeys.rooms.messages(event.roomId),
        (current) => {
          if (!current) {
            return current;
          }
          return { ...current, pages: upsertMessage(current.pages, message, "prepend") };
        },
      );
      if (foreground) {
        markForegroundRoomRead(event.roomId, message.sequence);
      }
    });

    void reconcileAfterConnect();
  });

  onUnmounted(() => {
    stopEvents?.();
  });

  watch(
    () => routeActiveRoomId(route),
    async (roomId, previous) => {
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
          queryClient.setQueryData<Directory>(queryKeys.directory, (current) =>
            current
              ? applyDirectoryEvent(current, {
                  type: "room.read.updated",
                  roomId: room.id,
                  lastReadSequence: room.lastReadSequence,
                  unreadCount: room.unreadCount,
                })
              : current,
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
        queryClient.setQueryData<Directory>(queryKeys.directory, (current) =>
          current
            ? applyDirectoryEvent(current, {
                type: "room.read.updated",
                roomId: room.id,
                lastReadSequence: room.lastReadSequence,
                unreadCount: room.unreadCount,
              })
            : current,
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
