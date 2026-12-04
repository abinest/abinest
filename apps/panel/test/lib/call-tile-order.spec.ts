import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type CallTileOrder, nextTileOrder } from "../../src/lib/call-tile-order.ts";

interface Change {
  cameras?: string[];
  speaking?: string[];
  ringing?: string[];
  pageSize?: number;
}

const everyone = ["bora", "me", "cem", "deniz", "ece", "furkan"];

function order(previous: CallTileOrder | null, change: Change = {}, ids = everyone) {
  return nextTileOrder(previous, {
    people: ids.map((id) => ({
      id,
      self: id === "me",
      ringing: change.ringing?.includes(id) ?? false,
    })),
    cameras: new Set(change.cameras),
    speaking: new Set(change.speaking),
    pageSize: change.pageSize ?? 4,
  });
}

describe("call tile order", () => {
  it("puts me, then cameras, then the rest, then ringing, keeping the list order", () => {
    const { ids } = order(null, { cameras: ["furkan", "deniz"], ringing: ["bora"] });

    assert.deepEqual(ids, ["me", "deniz", "furkan", "cem", "ece", "bora"]);
  });

  it("follows the list order without cameras", () => {
    assert.deepEqual(order(null).ids, ["me", "bora", "cem", "deniz", "ece", "furkan"]);
  });

  it("moves a camera that turns on ahead of every tile without one", () => {
    const next = order(order(null), { cameras: ["furkan"] });

    assert.deepEqual(next.ids, ["me", "furkan", "bora", "cem", "deniz", "ece"]);
  });

  it("swaps a speaker on a later page with the last quiet tile of the first", () => {
    const next = order(order(null), { speaking: ["ece"] });

    assert.deepEqual(next.ids, ["me", "bora", "cem", "ece", "deniz", "furkan"]);
  });

  it("displaces a tile without a camera before one with", () => {
    const cameras = ["cem", "deniz"];
    const next = order(order(null, { cameras }), { cameras, speaking: ["furkan"] });

    assert.deepEqual(next.ids, ["me", "cem", "deniz", "furkan", "ece", "bora"]);
  });

  it("displaces the one silent longest", () => {
    let state = order(null);
    state = order(state, { speaking: ["deniz"] });
    state = order(state, { speaking: ["bora"] });
    state = order(state, { speaking: ["ece"] });

    assert.deepEqual(state.ids.slice(0, 4), ["me", "bora", "ece", "deniz"]);
  });

  it("moves nothing when the speaker stops", () => {
    const promoted = order(order(null), { speaking: ["ece"] });

    assert.deepEqual(order(promoted).ids, promoted.ids);
  });

  it("brings several speakers forward without displacing each other or me", () => {
    const next = order(order(null), { speaking: ["ece", "furkan"] });

    assert.deepEqual(next.ids.slice(0, 4).sort(), ["bora", "ece", "furkan", "me"]);
    assert.equal(next.ids[0], "me");
  });

  it("changes nothing when nobody on the first page can give way", () => {
    const speaking = ["bora", "cem", "deniz", "ece"];
    const next = order(order(null), { speaking });

    assert.deepEqual(next.ids, order(null).ids);
  });

  it("brings a speaker forward again after a camera change sends them back", () => {
    const promoted = order(order(null), { speaking: ["furkan"] });

    const next = order(promoted, { cameras: ["bora", "cem", "deniz"], speaking: ["furkan"] });

    assert.ok(next.ids.indexOf("furkan") < 4);
  });

  it("drops who left, and puts a newcomer before the ringing", () => {
    const first = order(null, { ringing: ["bora"] }, ["me", "bora", "cem"]);

    const next = order(first, { ringing: ["bora"] }, ["me", "bora", "deniz"]);

    assert.deepEqual(next.ids, ["me", "deniz", "bora"]);
  });

  it("moves an answered participant out of the ringing ones", () => {
    const first = order(null, { ringing: ["bora", "cem"] }, ["me", "bora", "cem", "deniz"]);

    const next = order(first, { ringing: ["bora"] }, ["me", "bora", "cem", "deniz"]);

    assert.deepEqual(next.ids, ["me", "deniz", "cem", "bora"]);
  });
});
