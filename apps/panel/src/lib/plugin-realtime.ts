import {
  type PluginChannelAck,
  type PluginChannelEndedEvent,
  type PluginChannelEvent,
  type PluginChannelSubscribeInput,
} from "@abinest/contracts";
import {
  type PanelPluginChannel,
  type PanelPluginChannelStatus,
  type PanelPluginChannelTarget,
  type PanelPluginRealtime,
} from "@abinest/plugin-sdk-panel";
import { getCurrentScope, onScopeDispose, type ShallowRef, shallowRef } from "vue";

type EventHandler = Parameters<PanelPluginChannel["on"]>[1];
type ReconnectHandler = Parameters<PanelPluginChannel["onReconnect"]>[0];

interface Handle {
  events: Set<{ event: string; handler: EventHandler }>;
  reconnects: Set<{ handler: ReconnectHandler }>;
}

interface Subscription {
  id: string;
  input: PluginChannelSubscribeInput;
  status: ShallowRef<PanelPluginChannelStatus>;
  handles: Set<Handle>;
}

export interface PluginRealtimeHubDeps {
  /** Resolves to null when no answer arrived; the next connect asks again. */
  subscribe(input: PluginChannelSubscribeInput): Promise<PluginChannelAck | null>;
  unsubscribe(input: PluginChannelSubscribeInput): void;
  log(message: string, error: unknown): void;
}

export interface PluginRealtimeHub {
  /** The `realtime` a plugin sees in its runtime context; its channels are bound to `pluginId`. */
  createRealtime(pluginId: string): PanelPluginRealtime;
  dispatch(event: PluginChannelEvent | PluginChannelEndedEvent): void;
  connected(): void;
  disconnected(): void;
}

function subscriptionId(
  pluginId: string,
  channel: string,
  roomId?: string | null,
  key?: string | null,
): string {
  return JSON.stringify([pluginId, channel, roomId ?? null, key ?? null]);
}

function isLive({ status }: Subscription): boolean {
  return status.value === "joining" || status.value === "joined";
}

function track<T>(listeners: Set<T>, listener: T): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function createPluginRealtimeHub({
  subscribe,
  unsubscribe,
  log,
}: PluginRealtimeHubDeps): PluginRealtimeHub {
  const subscriptions = new Map<string, Subscription>();

  // `await` inside try catches a sync throw and a rejection alike; a sync handler still runs first.
  async function invoke(pluginId: string, call: () => unknown): Promise<void> {
    try {
      await call();
    } catch (error) {
      log(`[plugin:${pluginId}] realtime handler failed`, error);
    }
  }

  // A handler may add or remove listeners; neither takes effect on the delivery in progress.
  function deliver<T>(
    subscription: Subscription,
    listenersOf: (handle: Handle) => Set<T>,
    call: (listener: T) => unknown,
  ): void {
    const targets = [...subscription.handles].flatMap((handle) => {
      const listeners = listenersOf(handle);
      return [...listeners].map((listener) => ({ listeners, listener }));
    });
    for (const { listeners, listener } of targets) {
      if (listeners.has(listener)) {
        void invoke(subscription.input.pluginId, () => call(listener));
      }
    }
  }

  async function join(subscription: Subscription): Promise<void> {
    const ack = await subscribe(subscription.input);
    // The answer is stale once the subscription was released, replaced or ended.
    if (
      !ack ||
      subscriptions.get(subscription.id) !== subscription ||
      subscription.status.value !== "joining"
    ) {
      return;
    }
    if (!ack.ok) {
      subscription.status.value = ack.reason;
      return;
    }
    subscription.status.value = "joined";
    deliver(
      subscription,
      (handle) => handle.reconnects,
      ({ handler }) => handler(),
    );
  }

  function start(id: string, input: PluginChannelSubscribeInput): Subscription {
    const subscription: Subscription = {
      id,
      input,
      status: shallowRef("joining"),
      handles: new Set(),
    };
    subscriptions.set(id, subscription);
    void join(subscription);
    return subscription;
  }

  function open(
    pluginId: string,
    channel: string,
    { roomId, key }: PanelPluginChannelTarget,
  ): PanelPluginChannel {
    const id = subscriptionId(pluginId, channel, roomId, key);
    const subscription = subscriptions.get(id) ?? start(id, { pluginId, channel, roomId, key });
    const handle: Handle = { events: new Set(), reconnects: new Set() };
    subscription.handles.add(handle);

    const release = () => {
      handle.events.clear();
      handle.reconnects.clear();
      if (subscription.handles.delete(handle) && subscription.handles.size === 0) {
        subscriptions.delete(id);
        unsubscribe(subscription.input);
      }
    };
    if (getCurrentScope()) {
      onScopeDispose(release);
    }

    return {
      status: subscription.status,
      on: (event, handler) => track(handle.events, { event, handler }),
      onReconnect: (handler) => track(handle.reconnects, { handler }),
      release,
    };
  }

  return {
    createRealtime: (pluginId) => ({
      channel: (name, target) => open(pluginId, name, target),
    }),
    dispatch(event) {
      const subscription = subscriptions.get(
        subscriptionId(event.pluginId, event.channel, event.roomId, event.key),
      );
      if (!subscription || !isLive(subscription)) {
        return;
      }
      if (event.type === "plugin.channel.ended") {
        subscription.status.value = event.reason;
        return;
      }
      deliver(
        subscription,
        (handle) => handle.events,
        (listener) => (listener.event === event.event ? listener.handler(event.data) : undefined),
      );
    },
    connected() {
      for (const subscription of subscriptions.values()) {
        if (subscription.status.value === "joining") {
          void join(subscription);
        }
      }
    },
    disconnected() {
      for (const subscription of subscriptions.values()) {
        if (subscription.status.value === "joined") {
          subscription.status.value = "joining";
        }
      }
    },
  };
}
