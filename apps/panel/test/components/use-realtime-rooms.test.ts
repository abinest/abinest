import { type RealtimeEvent } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import { useRealtimeRooms } from "@/composables/useRealtimeRooms";
import { pluginRealtime } from "@/lib/plugin-realtime";

const socket = vi.hoisted(() => ({
  events: new Set<(event: unknown) => void>(),
  connects: new Set<() => void>(),
  subscribeRoom: vi.fn(),
}));

const route = vi.hoisted(() => ({ name: "room", params: { roomId: "r5" } }));

vi.mock("@/composables/useRealtimeSocket", () => ({
  useRealtimeSocket: vi.fn(),
  onRealtimeEvent: (listener: (event: unknown) => void) => {
    socket.events.add(listener);
    return () => socket.events.delete(listener);
  },
  onRealtimeConnect: (listener: () => void) => {
    socket.connects.add(listener);
    return () => socket.connects.delete(listener);
  },
  subscribeRoom: socket.subscribeRoom,
  unsubscribeRoom: vi.fn(),
}));

vi.mock("vue-router", () => ({ useRoute: () => route }));
vi.mock("@/router", () => ({ isRoomRouteName: (name: unknown) => name === "room" }));
vi.mock("@/stores/outbox.store", () => ({ useOutboxStore: () => ({ acceptCreated: vi.fn() }) }));
vi.mock("@/api/rooms.api", () => ({ roomsApi: { markRead: vi.fn() } }));

const pluginEvent: RealtimeEvent = {
  type: "plugin.event",
  roomId: "r5",
  pluginId: "board-plugin",
  event: "card.moved",
  data: { cardId: "c1" },
};

function emit(event: RealtimeEvent): void {
  for (const listener of socket.events) {
    listener(event);
  }
}

async function connect(): Promise<void> {
  for (const listener of socket.connects) {
    listener();
  }
  await flushPromises();
}

describe("useRealtimeRooms plugin events", () => {
  let wrapper: VueWrapper;
  const realtime = pluginRealtime.createRealtime("board-plugin");
  const stops: (() => void)[] = [];

  beforeEach(async () => {
    route.name = "room";
    route.params.roomId = "r5";
    socket.subscribeRoom.mockResolvedValue(true);
    wrapper = mount(
      defineComponent({
        setup() {
          useRealtimeRooms();
          return () => h("div");
        },
      }),
      { global: { plugins: [[VueQueryPlugin, { queryClient: new QueryClient() }]] as never } },
    );
    await flushPromises();
    socket.subscribeRoom.mockClear();
  });

  afterEach(() => {
    wrapper.unmount();
    for (const stop of stops.splice(0)) {
      stop();
    }
  });

  it("hands a plugin event to the plugin's listener for that room", () => {
    const handler = vi.fn();
    stops.push(realtime.on("r5", "card.moved", handler));

    emit(pluginEvent);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ cardId: "c1" });
  });

  it("signals the open room's listeners once its subscription is acknowledged", async () => {
    const handler = vi.fn();
    stops.push(realtime.onReconnect("r5", handler));

    await connect();

    expect(socket.subscribeRoom).toHaveBeenCalledWith("r5");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("signals again on the next connect", async () => {
    const handler = vi.fn();
    stops.push(realtime.onReconnect("r5", handler));

    await connect();
    await connect();

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("does not signal when the server rejects the subscription", async () => {
    socket.subscribeRoom.mockResolvedValue(false);
    const handler = vi.fn();
    stops.push(realtime.onReconnect("r5", handler));

    await connect();

    expect(handler).not.toHaveBeenCalled();
  });

  it("does not signal when the route changed before the acknowledgement", async () => {
    let acknowledge: (subscribed: boolean) => void = () => undefined;
    socket.subscribeRoom.mockReturnValue(
      new Promise<boolean>((resolve) => {
        acknowledge = resolve;
      }),
    );
    const first = vi.fn();
    const second = vi.fn();
    stops.push(realtime.onReconnect("r5", first), realtime.onReconnect("r7", second));

    await connect();
    route.params.roomId = "r7";
    acknowledge(true);
    await flushPromises();

    expect(first).not.toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it("does not signal listeners of a room that is not open", async () => {
    const handler = vi.fn();
    stops.push(realtime.onReconnect("r7", handler));

    await connect();

    expect(handler).not.toHaveBeenCalled();
  });

  it("does nothing on connect when no room is open", async () => {
    route.name = "home";
    const handler = vi.fn();
    stops.push(realtime.onReconnect("r5", handler));

    await connect();

    expect(socket.subscribeRoom).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
  });

  it("stops listening for connects when it unmounts", () => {
    wrapper.unmount();

    expect(socket.connects.size).toBe(0);
    expect(socket.events.size).toBe(0);
  });
});
