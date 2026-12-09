import { type PluginEvent } from "@abinest/contracts";
import { type PanelPluginRealtime } from "@abinest/plugin-sdk-panel";
import { getCurrentScope, onScopeDispose } from "vue";

type EventHandler = Parameters<PanelPluginRealtime["on"]>[2];
type ReconnectHandler = Parameters<PanelPluginRealtime["onReconnect"]>[1];

interface EventListener {
  pluginId: string;
  roomId: string;
  event: string;
  handler: EventHandler;
}

interface ReconnectListener {
  pluginId: string;
  roomId: string;
  handler: ReconnectHandler;
}

export interface PluginRealtimeHub {
  /** The `realtime` a plugin sees in its runtime context; every listener it adds is tagged with `pluginId`. */
  createRealtime(pluginId: string): PanelPluginRealtime;
  dispatch(event: PluginEvent): void;
  notifyReconnect(roomId: string): void;
}

export function createPluginRealtimeHub(
  log: (message: string, error: unknown) => void,
): PluginRealtimeHub {
  const eventListeners = new Set<EventListener>();
  const reconnectListeners = new Set<ReconnectListener>();

  function track<T>(listeners: Set<T>, listener: T): () => void {
    listeners.add(listener);
    const stop = () => {
      listeners.delete(listener);
    };
    if (getCurrentScope()) {
      onScopeDispose(stop);
    }
    return stop;
  }

  // `await` inside try catches a sync throw and a rejection alike; a sync handler still runs first.
  async function invoke(pluginId: string, call: () => unknown): Promise<void> {
    try {
      await call();
    } catch (error) {
      log(`[plugin:${pluginId}] realtime handler failed`, error);
    }
  }

  return {
    createRealtime: (pluginId) => ({
      on: (roomId, event, handler) => track(eventListeners, { pluginId, roomId, event, handler }),
      onReconnect: (roomId, handler) => track(reconnectListeners, { pluginId, roomId, handler }),
    }),
    dispatch(event) {
      for (const listener of [...eventListeners]) {
        if (
          eventListeners.has(listener) &&
          listener.pluginId === event.pluginId &&
          listener.roomId === event.roomId &&
          listener.event === event.event
        ) {
          void invoke(listener.pluginId, () => listener.handler(event.data));
        }
      }
    },
    notifyReconnect(roomId) {
      for (const listener of [...reconnectListeners]) {
        if (reconnectListeners.has(listener) && listener.roomId === roomId) {
          void invoke(listener.pluginId, () => listener.handler());
        }
      }
    },
  };
}

export const pluginRealtime = createPluginRealtimeHub((message, error) => {
  console.error(message, error);
});
