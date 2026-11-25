import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyPresenceSnapshot,
  applyPresenceUpdated,
  capPresenceWatchIds,
  readPresenceStatus,
  unionPresenceIds,
} from "../../src/lib/presence-coordinator.ts";

const PRESENCE_WATCH_MAX_IDS = 200;

describe("presence-coordinator", () => {
  it("unions unique ids across surfaces", () => {
    assert.deepEqual(unionPresenceIds([["a", "b"], ["b", "c"], []]), ["a", "b", "c"]);
  });

  it("caps watch ids at the server max", () => {
    const ids = Array.from({ length: PRESENCE_WATCH_MAX_IDS + 5 }, (_, i) => `u${i}`);
    const capped = capPresenceWatchIds(ids);
    assert.equal(capped.length, PRESENCE_WATCH_MAX_IDS);
    assert.equal(capped[0], "u0");
  });

  it("applies snapshot defaults missing ids to OFFLINE", () => {
    const next = applyPresenceSnapshot({ a: "AVAILABLE" }, ["a", "b"], { a: "BUSY" });
    assert.deepEqual(next, { a: "BUSY", b: "OFFLINE" });
  });

  it("ignores duplicate presence.updated values", () => {
    const current = { a: "AWAY" as const };
    const same = applyPresenceUpdated(current, "a", "AWAY");
    assert.equal(same, current);
    const changed = applyPresenceUpdated(current, "a", "BUSY");
    assert.deepEqual(changed, { a: "BUSY" });
  });

  it("defaults unseen ids to OFFLINE", () => {
    assert.equal(readPresenceStatus({}, "missing"), "OFFLINE");
    assert.equal(readPresenceStatus({ a: "AVAILABLE" }, "a"), "AVAILABLE");
  });
});
