import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type PluginEmbedUpdatedEvent } from "@abinest/contracts";
import { nextTick, watchEffect } from "vue";

import { createEmbedDataStore } from "../../src/lib/embed-data-store.ts";

const event = (roomId: string, embedId: string, data: PluginEmbedUpdatedEvent["data"]) => ({
  type: "plugin.embed.updated" as const,
  roomId,
  embedId,
  pluginId: "poll-plugin",
  kind: "poll",
  data,
});

describe("createEmbedDataStore", () => {
  it("is null until the first event for an embed", () => {
    const store = createEmbedDataStore();
    store.open("r1");
    assert.equal(store.dataFor("e1"), null);
    assert.equal(store.apply(event("r1", "e1", { voterCount: 1 })), true);
    assert.deepEqual(store.dataFor("e1"), { voterCount: 1 });
    assert.equal(store.dataFor("e2"), null);
  });

  it("replaces the data of an embed with each event", () => {
    const store = createEmbedDataStore();
    store.open("r1");
    store.apply(event("r1", "e1", { voterCount: 1 }));
    store.apply(event("r1", "e1", { voterCount: 2 }));
    assert.deepEqual(store.dataFor("e1"), { voterCount: 2 });
  });

  it("ignores events for another room, and before any room is open", () => {
    const store = createEmbedDataStore();
    assert.equal(store.apply(event("r1", "e1", { a: 1 })), false);
    store.open("r1");
    assert.equal(store.apply(event("r2", "e1", { a: 1 })), false);
    assert.equal(store.dataFor("e1"), null);
  });

  it("clears on a room change but not when the same room is opened again", () => {
    const store = createEmbedDataStore();
    store.open("r1");
    store.apply(event("r1", "e1", { a: 1 }));
    store.open("r1");
    assert.deepEqual(store.dataFor("e1"), { a: 1 });
    store.open("r2");
    assert.equal(store.dataFor("e1"), null);
    store.open(null);
    assert.equal(store.apply(event("r2", "e1", { a: 1 })), false);
  });

  it("notifies a reader of one embed only when that embed changes", async () => {
    const store = createEmbedDataStore();
    store.open("r1");
    const seen: unknown[] = [];
    watchEffect(() => {
      seen.push(store.dataFor("e1"));
    });
    store.apply(event("r1", "e2", { a: 1 }));
    await nextTick();
    store.apply(event("r1", "e1", { a: 2 }));
    await nextTick();
    assert.deepEqual(seen, [null, { a: 2 }]);
  });
});
