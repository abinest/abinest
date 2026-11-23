import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ref } from "vue";

import {
  createSetupRegistrations,
  createSlotRegistry,
} from "../../src/lib/panel-plugin-registry.ts";

const ctx = (pluginId: string) => ({
  pluginId,
  version: "1.0.0",
  api: {} as never,
  t: (key: string) => key,
  locale: ref("en"),
});
const comp = (name: string) => ({ name });

describe("createSetupRegistrations", () => {
  it("returns buffered registrations on finish", () => {
    const reg = createSetupRegistrations("hello");
    reg.slots.register("room.header.actions", comp("A"));
    assert.equal(reg.finish()?.length, 1);
  });

  it("discards everything when a slot id is unknown", () => {
    const reg = createSetupRegistrations("hello");
    reg.slots.register("room.header.actions", comp("A"));
    assert.throws(() => reg.slots.register("nope", comp("B")));
    assert.equal(reg.finish(), null);
  });

  it("throws on register after finish", () => {
    const reg = createSetupRegistrations("hello");
    reg.finish();
    assert.throws(() => reg.slots.register("room.header.actions", comp("A")));
  });
});

describe("createSlotRegistry", () => {
  it("orders entries by pluginId and replaces a plugin's earlier entries", () => {
    const registry = createSlotRegistry();
    registry.commit("zeta", [{ slot: "room.header.actions", component: comp("Z") }], ctx("zeta"));
    registry.commit("alpha", [{ slot: "room.header.actions", component: comp("A") }], ctx("alpha"));
    assert.deepEqual(
      registry.entriesFor("room.header.actions").map((e) => e.pluginId),
      ["alpha", "zeta"],
    );
    registry.commit(
      "alpha",
      [{ slot: "room.header.actions", component: comp("A2") }],
      ctx("alpha"),
    );
    assert.equal(registry.entriesFor("room.header.actions").length, 2);
  });

  it("is empty for a slot nothing registered into", () => {
    assert.deepEqual(createSlotRegistry().entriesFor("room.header.actions"), []);
  });
});
