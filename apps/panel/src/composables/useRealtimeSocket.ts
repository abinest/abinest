import {
  type PluginChannelAck,
  pluginChannelAckSchema,
  type PluginChannelSubscribeInput,
  type PluginChannelUnsubscribeInput,
  type RealtimeEvent,
  realtimeEventSchema,
  roomSubscribeAckSchema,
  roomSubscribeErrorSchema,
} from "@abinest/contracts";
import { io, type Socket } from "socket.io-client";
import { type ComputedRef, computed, watch } from "vue";

import { useAuthStore } from "@/stores/auth.store";

let socket: Socket | null = null;
let subscribedRoomId: string | null = null;
const listeners = new Set<(event: RealtimeEvent) => void>();
const connectListeners = new Set<() => void>();
const disconnectListeners = new Set<() => void>();

function ensureSocket(): Socket {
  if (socket?.connected) {
    return socket;
  }
  if (socket) {
    socket.connect();
    return socket;
  }

  socket = io("/rooms", {
    path: "/socket.io",
    withCredentials: true,
    transports: ["websocket", "polling"],
    autoConnect: true,
  });

  socket.on("event", (payload: unknown) => {
    const parsed = realtimeEventSchema.safeParse(payload);
    if (!parsed.success) {
      return;
    }
    for (const listener of listeners) {
      listener(parsed.data);
    }
  });

  socket.on("connect", () => {
    if (subscribedRoomId) {
      void subscribeRoom(subscribedRoomId);
    }
    for (const listener of connectListeners) {
      listener();
    }
  });

  socket.on("disconnect", () => {
    for (const listener of disconnectListeners) {
      listener();
    }
  });

  return socket;
}

/** Current Socket.IO client, if created. */
export function getRealtimeSocket(): Socket | null {
  return socket;
}

/** Fires on every successful connect/reconnect (after room re-subscribe). */
export function onRealtimeConnect(listener: () => void): () => void {
  connectListeners.add(listener);
  return () => {
    connectListeners.delete(listener);
  };
}

export function onRealtimeDisconnect(listener: () => void): () => void {
  disconnectListeners.add(listener);
  return () => {
    disconnectListeners.delete(listener);
  };
}

function disconnectSocket(): void {
  subscribedRoomId = null;
  if (!socket) {
    return;
  }
  // Disconnect first so the `disconnect` listeners still hear a sign-out.
  socket.disconnect();
  socket.removeAllListeners();
  socket = null;
}

export async function subscribeRoom(roomId: string): Promise<boolean> {
  subscribedRoomId = roomId;
  if (!socket?.connected) {
    return false;
  }
  const response: unknown = await socket.emitWithAck("room.subscribe", { roomId });
  const ack = roomSubscribeAckSchema.safeParse(response);
  if (ack.success) {
    return true;
  }
  roomSubscribeErrorSchema.safeParse(response);
  return false;
}

export async function unsubscribeRoom(roomId: string): Promise<void> {
  if (subscribedRoomId === roomId) {
    subscribedRoomId = null;
  }
  if (!socket?.connected) {
    return;
  }
  await socket.emitWithAck("room.unsubscribe", { roomId });
}

/** Null when the socket did not carry an answer; subscribe again after the next connect. */
export async function subscribePluginChannel(
  input: PluginChannelSubscribeInput,
): Promise<PluginChannelAck | null> {
  // Never emit while offline: socket.io would buffer it and replay a stale subscription.
  if (!socket?.connected) {
    return null;
  }
  try {
    const response: unknown = await socket.emitWithAck("plugin.channel.subscribe", input);
    return pluginChannelAckSchema.parse(response);
  } catch {
    return null;
  }
}

export function unsubscribePluginChannel(input: PluginChannelUnsubscribeInput): void {
  if (socket?.connected) {
    socket.emit("plugin.channel.unsubscribe", input);
  }
}

export function onRealtimeEvent(listener: (event: RealtimeEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Keeps a single app-scope Socket.IO connection tied to the cookie session. */
export function useRealtimeSocket(): { isConnected: ComputedRef<boolean> } {
  const auth = useAuthStore();

  watch(
    () => auth.user,
    (next) => {
      if (!next) {
        disconnectSocket();
        return;
      }
      ensureSocket();
    },
    { immediate: true },
  );

  return {
    isConnected: computed(() => Boolean(socket?.connected)),
  };
}
