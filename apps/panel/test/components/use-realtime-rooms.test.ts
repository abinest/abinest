import { type RealtimeEvent } from "@abinest/contracts";
import { type PanelPluginChannel } from "@abinest/plugin-sdk-panel";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import { useRealtimeRooms } from "@/composables/useRealtimeRooms";
import { pluginRealtime } from "@/plugins/panel-plugins/realtime";

const socket = vi.hoisted(() => ({
  events: new Set<(event: unknown) => void>(),
  connects: new Set<() => void>(),
  disconnects: new Set<() => void>(),
  subscribePluginChannel: vi.fn(),
}));

const route = vi.hoisted(() => ({ name: "room", params: { roomId: "r5" } }));

vi.mock("@/composables/useRealtimeSocket", () => {
  const listen = <T>(listeners: Set<T>) => {
    return (listener: T) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    };
  };
  return {
    useRealtimeSocket: vi.fn(),
    onRealtimeEvent: listen(socket.events),
    onRealtimeConnect: listen(socket.connects),
    onRealtimeDisconnect: listen(socket.disconnects),
    subscribeRoom: vi.fn(),
    unsubscribeRoom: vi.fn(),
    subscribePluginChannel: socket.subscribePluginChannel,
    unsubscribePluginChannel: vi.fn(),
  };
});

vi.mock("vue-router", () => ({ useRoute: () => route }));
vi.mock("@/router", () => ({ isRoomRouteName: (name: unknown) => name === "room" }));
vi.mock("@/stores/outbox.store", () => ({ useOutboxStore: () => ({ acceptCreated: vi.fn() }) }));
vi.mock("@/api/rooms.api", () => ({ roomsApi: { markRead: vi.fn() } }));

const address = { pluginId: "board-plugin", channel: "cards", roomId: "r5", key: null };

function emit(event: RealtimeEvent): void {
  for (const listener of socket.events) {
    listener(event);
  }
}

async function fire(listeners: Set<() => void>): Promise<void> {
  for (const listener of listeners) {
    listener();
  }
  await flushPromises();
}

describe("useRealtimeRooms plugin channels", () => {
  let wrapper: VueWrapper;
  let channel: PanelPluginChannel;

  beforeEach(async () => {
    socket.subscribePluginChannel.mockResolvedValue({ ok: true });
    wrapper = mount(
      defineComponent({
        setup() {
          useRealtimeRooms();
          return () => h("div");
        },
      }),
      { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] as never } },
    );
    channel = pluginRealtime.createRealtime("board-plugin").channel("cards", { roomId: "r5" });
    await flushPromises();
    socket.subscribePluginChannel.mockClear();
  });

  afterEach(() => {
    channel.release();
    wrapper.unmount();
  });

  it("hands a channel event to the matching handle", () => {
    const handler = vi.fn();
    channel.on("card.moved", handler);

    emit({ type: "plugin.channel.event", ...address, event: "card.moved", data: { cardId: "c1" } });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ cardId: "c1" });
  });

  it("reports an ended channel on the handle", () => {
    emit({ type: "plugin.channel.ended", ...address, reason: "closed" });

    expect(channel.status.value).toBe("closed");
  });

  it("subscribes the channel again after a disconnect", async () => {
    await fire(socket.disconnects);
    expect(channel.status.value).toBe("joining");

    await fire(socket.connects);

    expect(socket.subscribePluginChannel).toHaveBeenCalledTimes(1);
    expect(channel.status.value).toBe("joined");
  });

  it("stops listening to the socket when it unmounts", () => {
    wrapper.unmount();

    expect(socket.events.size).toBe(0);
    expect(socket.connects.size).toBe(0);
    expect(socket.disconnects.size).toBe(0);
  });
});
