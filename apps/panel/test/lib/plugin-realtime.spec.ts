import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { effectScope } from "vue";

import { createPluginRealtimeHub } from "../../src/lib/plugin-realtime.ts";

import type { PluginEvent } from "@abinest/contracts";

const event = (overrides: Partial<PluginEvent> = {}): PluginEvent => ({
  type: "plugin.event",
  roomId: "r5",
  pluginId: "board-plugin",
  event: "card.moved",
  data: { cardId: "c1" },
  ...overrides,
});

function harness() {
  const logs: { message: string; error: unknown }[] = [];
  const hub = createPluginRealtimeHub((message, error) => logs.push({ message, error }));
  const realtime = hub.createRealtime("board-plugin");
  return { hub, realtime, logs };
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe("plugin realtime events", () => {
  it("calls a matching listener once with the event data", () => {
    const { hub, realtime } = harness();
    const received: unknown[] = [];
    realtime.on("r5", "card.moved", (data) => {
      received.push(data);
    });

    hub.dispatch(event());

    assert.deepEqual(received, [{ cardId: "c1" }]);
  });

  it("ignores another plugin's event for the same room and name", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    realtime.on("r5", "card.moved", () => {
      calls += 1;
    });

    hub.dispatch(event({ pluginId: "kanban-plugin" }));

    assert.equal(calls, 0);
  });

  it("ignores another room and another event name", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    realtime.on("r5", "card.moved", () => {
      calls += 1;
    });

    hub.dispatch(event({ roomId: "r7" }));
    hub.dispatch(event({ event: "card.removed" }));

    assert.equal(calls, 0);
  });

  it("keeps two plugins' listeners apart", () => {
    const { hub } = harness();
    const seen: string[] = [];
    hub.createRealtime("board-plugin").on("r5", "card.moved", () => seen.push("board"));
    hub.createRealtime("kanban-plugin").on("r5", "card.moved", () => seen.push("kanban"));

    hub.dispatch(event({ pluginId: "kanban-plugin" }));

    assert.deepEqual(seen, ["kanban"]);
  });

  it("stops calling a listener after its returned function runs", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    const stop = realtime.on("r5", "card.moved", () => {
      calls += 1;
    });

    stop();
    hub.dispatch(event());

    assert.equal(calls, 0);
  });

  it("removes listeners when the effect scope that added them is disposed", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    const scope = effectScope();
    scope.run(() => {
      realtime.on("r5", "card.moved", () => {
        calls += 1;
      });
      realtime.onReconnect("r5", () => {
        calls += 1;
      });
    });

    scope.stop();
    hub.dispatch(event());
    hub.notifyReconnect("r5");

    assert.equal(calls, 0);
  });

  it("does not call a listener removed by an earlier handler of the same event", () => {
    const { hub, realtime } = harness();
    const seen: string[] = [];
    let stopSecond = () => {};
    realtime.on("r5", "card.moved", () => {
      seen.push("first");
      stopSecond();
    });
    stopSecond = realtime.on("r5", "card.moved", () => seen.push("second"));

    hub.dispatch(event());

    assert.deepEqual(seen, ["first"]);
  });

  it("logs a throwing handler and still calls the next one", () => {
    const { hub, realtime, logs } = harness();
    const boom = new Error("boom");
    let called = false;
    realtime.on("r5", "card.moved", () => {
      throw boom;
    });
    realtime.on("r5", "card.moved", () => {
      called = true;
    });

    hub.dispatch(event());

    assert.equal(called, true);
    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.message, "[plugin:board-plugin] realtime handler failed");
    assert.equal(logs[0].error, boom);
  });

  it("logs a rejecting handler and still calls the next one", async () => {
    const { hub, realtime, logs } = harness();
    const boom = new Error("boom");
    let called = false;
    realtime.on("r5", "card.moved", () => Promise.reject(boom));
    realtime.on("r5", "card.moved", () => {
      called = true;
    });

    hub.dispatch(event());
    await settle();

    assert.equal(called, true);
    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.error, boom);
  });
});

describe("plugin realtime reconnect", () => {
  it("calls only the listeners of the signalled room", () => {
    const { hub, realtime } = harness();
    const seen: string[] = [];
    realtime.onReconnect("r5", () => seen.push("r5"));
    realtime.onReconnect("r7", () => seen.push("r7"));

    hub.notifyReconnect("r5");

    assert.deepEqual(seen, ["r5"]);
  });

  it("signals every plugin that listens to the room", () => {
    const { hub } = harness();
    const seen: string[] = [];
    hub.createRealtime("board-plugin").onReconnect("r5", () => seen.push("board"));
    hub.createRealtime("kanban-plugin").onReconnect("r5", () => seen.push("kanban"));

    hub.notifyReconnect("r5");

    assert.deepEqual(seen, ["board", "kanban"]);
  });

  it("signals again on each reconnect", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    realtime.onReconnect("r5", () => {
      calls += 1;
    });

    hub.notifyReconnect("r5");
    hub.notifyReconnect("r5");

    assert.equal(calls, 2);
  });

  it("stops after the returned function runs", () => {
    const { hub, realtime } = harness();
    let calls = 0;
    const stop = realtime.onReconnect("r5", () => {
      calls += 1;
    });

    stop();
    hub.notifyReconnect("r5");

    assert.equal(calls, 0);
  });

  it("logs a throwing handler and still calls the next one", () => {
    const { hub, realtime, logs } = harness();
    let called = false;
    realtime.onReconnect("r5", () => {
      throw new Error("boom");
    });
    realtime.onReconnect("r5", () => {
      called = true;
    });

    hub.notifyReconnect("r5");

    assert.equal(called, true);
    assert.equal(logs.length, 1);
  });
});
