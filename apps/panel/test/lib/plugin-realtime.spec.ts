import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { effectScope } from "vue";

import { createPluginRealtimeHub } from "../../src/lib/plugin-realtime.ts";

import type {
  PluginChannelAck,
  PluginChannelEndedEvent,
  PluginChannelEvent,
  PluginChannelSubscribeInput,
} from "@abinest/contracts";

const event = (overrides: Partial<PluginChannelEvent> = {}): PluginChannelEvent => ({
  type: "plugin.channel.event",
  pluginId: "poll-plugin",
  channel: "session",
  roomId: "r1",
  key: "s1",
  event: "vote.cast",
  data: { optionId: "o1" },
  ...overrides,
});

const ended = (reason: PluginChannelEndedEvent["reason"]): PluginChannelEndedEvent => ({
  type: "plugin.channel.ended",
  pluginId: "poll-plugin",
  channel: "session",
  roomId: "r1",
  key: "s1",
  reason,
});

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

const SESSION = { roomId: "r1", key: "s1" };

function harness() {
  const subscribes: PluginChannelSubscribeInput[] = [];
  const unsubscribes: PluginChannelSubscribeInput[] = [];
  const pending: ((ack: PluginChannelAck | null) => void)[] = [];
  const logs: { message: string; error: unknown }[] = [];
  const hub = createPluginRealtimeHub({
    subscribe: (input) => {
      subscribes.push(input);
      return new Promise((resolve) => pending.push(resolve));
    },
    unsubscribe: (input) => unsubscribes.push(input),
    log: (message, error) => logs.push({ message, error }),
  });
  const realtime = hub.createRealtime("poll-plugin");

  async function answer(ack: PluginChannelAck | null = { ok: true }): Promise<void> {
    for (const resolve of pending.splice(0)) {
      resolve(ack);
    }
    await settle();
  }

  function reconnect(): void {
    hub.disconnected();
    hub.connected();
  }

  return { hub, realtime, subscribes, unsubscribes, logs, answer, reconnect };
}

describe("plugin channel subscriptions", () => {
  it("sends one subscribe for twelve handles and joins them all", async () => {
    const { realtime, subscribes, answer } = harness();
    const handles = Array.from({ length: 12 }, () => realtime.channel("cards", { roomId: "r1" }));

    assert.equal(subscribes.length, 1);
    assert.deepEqual(subscribes[0], {
      pluginId: "poll-plugin",
      channel: "cards",
      roomId: "r1",
      key: undefined,
    });
    assert.ok(handles.every((handle) => handle.status.value === "joining"));

    await answer();

    assert.ok(handles.every((handle) => handle.status.value === "joined"));
  });

  it("keeps channels, targets and plugins apart", () => {
    const { hub, realtime, subscribes } = harness();
    realtime.channel("session", SESSION);
    realtime.channel("session", { roomId: "r1", key: "s2" });
    realtime.channel("session", { roomId: "r2", key: "s1" });
    realtime.channel("cards", SESSION);
    hub.createRealtime("kanban-plugin").channel("session", SESSION);

    assert.equal(subscribes.length, 5);
    assert.equal(subscribes[4]?.pluginId, "kanban-plugin");
  });

  for (const reason of ["denied", "unavailable"] as const) {
    it(`gives every handle the ${reason} refusal and delivers nothing`, async () => {
      const { hub, realtime, answer } = harness();
      const handles = [realtime.channel("session", SESSION), realtime.channel("session", SESSION)];
      let calls = 0;
      for (const handle of handles) {
        handle.on("vote.cast", () => (calls += 1));
        handle.onReconnect(() => (calls += 1));
      }

      await answer({ ok: false, reason });
      hub.dispatch(event());

      assert.ok(handles.every((handle) => handle.status.value === reason));
      assert.equal(calls, 0);
    });
  }

  it("stays joining without an answer and asks again on the next connect", async () => {
    const { hub, realtime, subscribes, answer } = harness();
    const handle = realtime.channel("session", SESSION);

    await answer(null);
    assert.equal(handle.status.value, "joining");

    hub.connected();
    await answer();

    assert.equal(subscribes.length, 2);
    assert.equal(handle.status.value, "joined");
  });
});

describe("plugin channel events", () => {
  it("hands a matching event's data to the handler once", async () => {
    const { hub, realtime, answer } = harness();
    const received: unknown[] = [];
    realtime.channel("session", SESSION).on("vote.cast", (data) => received.push(data));
    await answer();

    hub.dispatch(event());

    assert.deepEqual(received, [{ optionId: "o1" }]);
  });

  it("delivers an event that arrives before the acknowledgement", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    realtime.channel("session", SESSION).on("vote.cast", () => (calls += 1));

    hub.dispatch(event());

    assert.equal(calls, 1);
  });

  it("matches a channel without a room or key", async () => {
    const { hub, realtime, answer } = harness();
    let calls = 0;
    realtime.channel("lobby", {}).on("vote.cast", () => (calls += 1));
    await answer();

    hub.dispatch(event({ channel: "lobby", roomId: null, key: null }));

    assert.equal(calls, 1);
  });

  it("ignores another key, room, channel, plugin and event name", async () => {
    const { hub, realtime, answer } = harness();
    let calls = 0;
    realtime.channel("session", SESSION).on("vote.cast", () => (calls += 1));
    await answer();

    hub.dispatch(event({ key: "s2" }));
    hub.dispatch(event({ key: null }));
    hub.dispatch(event({ roomId: "r2" }));
    hub.dispatch(event({ channel: "cards" }));
    hub.dispatch(event({ pluginId: "kanban-plugin" }));
    hub.dispatch(event({ event: "vote.removed" }));

    assert.equal(calls, 0);
  });

  it("stops calling a handler after its returned function runs", async () => {
    const { hub, realtime, answer } = harness();
    let calls = 0;
    const stop = realtime.channel("session", SESSION).on("vote.cast", () => (calls += 1));
    await answer();

    stop();
    hub.dispatch(event());

    assert.equal(calls, 0);
  });

  it("does not call a handler removed by an earlier handler of the same event", async () => {
    const { hub, realtime, answer } = harness();
    const first = realtime.channel("session", SESSION);
    const second = realtime.channel("session", SESSION);
    const seen: string[] = [];
    first.on("vote.cast", () => {
      seen.push("first");
      second.release();
    });
    second.on("vote.cast", () => seen.push("second"));
    await answer();

    hub.dispatch(event());

    assert.deepEqual(seen, ["first"]);
  });

  it("logs a throwing and a rejecting handler and still calls the others", async () => {
    const { hub, realtime, logs, answer } = harness();
    const thrown = new Error("thrown");
    const rejected = new Error("rejected");
    const handle = realtime.channel("session", SESSION);
    let called = false;
    handle.on("vote.cast", () => {
      throw thrown;
    });
    handle.on("vote.cast", () => Promise.reject(rejected));
    handle.on("vote.cast", () => (called = true));
    await answer();

    hub.dispatch(event());
    await settle();

    assert.equal(called, true);
    assert.deepEqual(
      logs.map((log) => log.error),
      [thrown, rejected],
    );
    assert.equal(logs[0]?.message, "[plugin:poll-plugin] realtime handler failed");
  });
});

describe("plugin channel release", () => {
  it("unsubscribes when the only handle is released and stops its handlers", async () => {
    const { hub, realtime, unsubscribes, answer } = harness();
    let calls = 0;
    const handle = realtime.channel("session", SESSION);
    handle.on("vote.cast", () => (calls += 1));
    await answer();

    handle.release();
    handle.release();
    hub.dispatch(event());

    assert.equal(unsubscribes.length, 1);
    assert.equal(unsubscribes[0]?.key, "s1");
    assert.equal(calls, 0);
  });

  it("releases a handle when its effect scope is disposed", async () => {
    const { realtime, unsubscribes, answer } = harness();
    const scope = effectScope();
    scope.run(() => realtime.channel("cards", { roomId: "r1" }));
    await answer();

    scope.stop();

    assert.equal(unsubscribes.length, 1);
  });

  it("keeps the subscription while another handle remains", async () => {
    const { hub, realtime, unsubscribes, answer } = harness();
    const seen: string[] = [];
    const first = realtime.channel("session", SESSION);
    const second = realtime.channel("session", SESSION);
    first.on("vote.cast", () => seen.push("first"));
    second.on("vote.cast", () => seen.push("second"));
    await answer();

    first.release();
    hub.dispatch(event());

    assert.equal(unsubscribes.length, 0);
    assert.deepEqual(seen, ["second"]);
  });

  it("ignores the answer to a subscription released before it arrived", async () => {
    const { realtime, subscribes, unsubscribes, answer } = harness();
    const first = realtime.channel("session", SESSION);
    let calls = 0;
    first.onReconnect(() => (calls += 1));
    first.release();
    const second = realtime.channel("session", SESSION);

    assert.equal(unsubscribes.length, 1);
    assert.equal(subscribes.length, 2);
    await answer();

    assert.equal(calls, 0);
    assert.equal(first.status.value, "joining");
    assert.equal(second.status.value, "joined");
  });
});

describe("plugin channel reconnect", () => {
  it("runs onReconnect once on the first acknowledgement", async () => {
    const { realtime, answer } = harness();
    let calls = 0;
    realtime.channel("session", SESSION).onReconnect(() => (calls += 1));

    await answer();

    assert.equal(calls, 1);
  });

  it("shows joining while disconnected, resubscribes and runs every onReconnect once", async () => {
    const { hub, realtime, subscribes, answer } = harness();
    const handles = [realtime.channel("session", SESSION), realtime.channel("session", SESSION)];
    let calls = 0;
    for (const handle of handles) {
      handle.onReconnect(() => (calls += 1));
    }
    await answer();
    calls = 0;

    hub.disconnected();
    assert.ok(handles.every((handle) => handle.status.value === "joining"));
    assert.equal(subscribes.length, 1);

    hub.connected();
    await answer();

    assert.equal(subscribes.length, 2);
    assert.ok(handles.every((handle) => handle.status.value === "joined"));
    assert.equal(calls, 2);
  });

  it("does not run onReconnect when the subscription is refused after a reconnect", async () => {
    const { realtime, answer, reconnect } = harness();
    const handle = realtime.channel("session", SESSION);
    let calls = 0;
    handle.onReconnect(() => (calls += 1));
    await answer();

    reconnect();
    await answer({ ok: false, reason: "denied" });

    assert.equal(handle.status.value, "denied");
    assert.equal(calls, 1);
  });

  it("does not run an onReconnect handler after it was removed", async () => {
    const { realtime, answer } = harness();
    let calls = 0;
    const stop = realtime.channel("session", SESSION).onReconnect(() => (calls += 1));

    stop();
    await answer();

    assert.equal(calls, 0);
  });

  it("logs a throwing onReconnect handler and still calls the next one", async () => {
    const { realtime, logs, answer } = harness();
    const handle = realtime.channel("session", SESSION);
    let called = false;
    handle.onReconnect(() => {
      throw new Error("boom");
    });
    handle.onReconnect(() => (called = true));

    await answer();

    assert.equal(called, true);
    assert.equal(logs.length, 1);
  });
});

describe("plugin channel ended", () => {
  for (const reason of ["kicked", "closed", "revoked", "unavailable"] as const) {
    it(`reports ${reason} on every handle and neither delivers nor resubscribes`, async () => {
      const { hub, realtime, subscribes, answer, reconnect } = harness();
      const handles = [realtime.channel("session", SESSION), realtime.channel("session", SESSION)];
      let calls = 0;
      handles[0]?.on("vote.cast", () => (calls += 1));
      await answer();

      hub.dispatch(ended(reason));
      hub.dispatch(event());
      reconnect();

      assert.ok(handles.every((handle) => handle.status.value === reason));
      assert.equal(calls, 0);
      assert.equal(subscribes.length, 1);
    });
  }

  it("keeps the reason when the acknowledgement arrives after it", async () => {
    const { hub, realtime, answer } = harness();
    const handle = realtime.channel("session", SESSION);

    hub.dispatch(ended("kicked"));
    await answer();

    assert.equal(handle.status.value, "kicked");
  });

  it("subscribes again only after every earlier handle was released", async () => {
    const { hub, realtime, subscribes, answer } = harness();
    const first = realtime.channel("session", SESSION);
    await answer();
    hub.dispatch(ended("closed"));

    const second = realtime.channel("session", SESSION);
    assert.equal(second.status.value, "closed");
    assert.equal(subscribes.length, 1);

    first.release();
    second.release();
    const third = realtime.channel("session", SESSION);

    assert.equal(third.status.value, "joining");
    assert.equal(subscribes.length, 2);
  });
});
