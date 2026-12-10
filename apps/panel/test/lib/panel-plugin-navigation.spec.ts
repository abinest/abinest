import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createPluginNavigation,
  type PluginRoomLocation,
} from "../../src/lib/panel-plugin-navigation.ts";

function recorder() {
  const calls: [PluginRoomLocation, boolean][] = [];
  const navigation = createPluginNavigation((location, replace) => calls.push([location, replace]));
  return { calls, navigation };
}

const room = (roomId: string, query: Record<string, string>): PluginRoomLocation => ({
  name: "rooms",
  params: { roomId },
  query,
});

describe("createPluginNavigation", () => {
  it("adds a history entry by default", () => {
    const { calls, navigation } = recorder();
    navigation.openRoom("r1", { query: { issue: "42" } });
    assert.deepEqual(calls, [[room("r1", { issue: "42" }), false]]);
  });

  it("replaces the current entry on request", () => {
    const { calls, navigation } = recorder();
    navigation.openRoom("r1", { query: { filter: "bug" }, replace: true });
    assert.deepEqual(calls, [[room("r1", { filter: "bug" }), true]]);
  });

  it("sets the whole query, empty when none is given", () => {
    const { calls, navigation } = recorder();
    navigation.openRoom("r1");
    assert.deepEqual(calls, [[room("r1", {}), false]]);
  });

  it("throws on invalid input without navigating", () => {
    const { calls, navigation } = recorder();
    assert.throws(() => navigation.openRoom(""), /room id/);
    assert.throws(() => navigation.openRoom(undefined as never), /room id/);
    assert.throws(() => navigation.openRoom("r1", { query: { Issue: "42" } }), /query key/);
    assert.throws(() => navigation.openRoom("r1", { query: { issue: 42 } as never }), /"issue"/);
    assert.deepEqual(calls, []);
  });
});
