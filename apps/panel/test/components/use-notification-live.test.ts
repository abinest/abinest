import { type RealtimeEvent } from "@abinest/contracts";
import { QueryClient, VueQueryPlugin } from "@tanstack/vue-query";
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import { useNotificationLive } from "@/composables/useNotificationLive";

const realtime = vi.hoisted(() => ({
  events: new Set<(event: unknown) => void>(),
  connects: new Set<() => void>(),
}));

vi.mock("@/composables/useRealtimeSocket", () => ({
  onRealtimeEvent: (listener: (event: unknown) => void) => {
    realtime.events.add(listener);
    return () => realtime.events.delete(listener);
  },
  onRealtimeConnect: (listener: () => void) => {
    realtime.connects.add(listener);
    return () => realtime.connects.delete(listener);
  },
}));

const refreshed = { queryKey: ["notifications"] };

function emit(event: RealtimeEvent): void {
  for (const listener of realtime.events) {
    listener(event);
  }
}

function connect(): void {
  for (const listener of realtime.connects) {
    listener();
  }
}

describe("useNotificationLive", () => {
  let wrapper: VueWrapper;
  let invalidate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    const queryClient = new QueryClient();
    invalidate = vi.spyOn(queryClient, "invalidateQueries");
    wrapper = mount(
      defineComponent({
        setup() {
          useNotificationLive();
          return () => h("div");
        },
      }),
      { global: { plugins: [[VueQueryPlugin, { queryClient }]] as never } },
    );
  });

  afterEach(() => {
    wrapper.unmount();
  });

  it.each(["notification.created", "notification.read"] as const)(
    "refreshes the notification lists on %s",
    (type) => {
      emit({ type, notificationType: "call.missed" });

      expect(invalidate.mock.calls).toEqual([[refreshed]]);
    },
  );

  it("refreshes the notification lists on every connect", () => {
    connect();
    connect();

    expect(invalidate.mock.calls).toEqual([[refreshed], [refreshed]]);
  });

  it("ignores unrelated events", () => {
    emit({ type: "directory.changed" });

    expect(invalidate).not.toHaveBeenCalled();
  });

  it("stops refreshing once unmounted", () => {
    wrapper.unmount();

    emit({ type: "notification.created", notificationType: "call.missed" });
    connect();

    expect(invalidate).not.toHaveBeenCalled();
  });
});
