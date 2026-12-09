import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { EMBED_DATA_MAX_BYTES, pluginEventNameSchema, realtimeEventSchema } from "../../src";

const valid = {
  type: "plugin.event",
  roomId: "r5",
  pluginId: "board-plugin",
  event: "card.moved",
  data: { cardId: "c1", column: "done" },
};

describe("plugin event name", () => {
  for (const name of ["card.moved", "moved", "card-moved", "a.b.c", "x".repeat(64)]) {
    it(`accepts ${name.length > 20 ? `a ${name.length}-character name` : name}`, () => {
      assert.equal(pluginEventNameSchema.safeParse(name).success, true);
    });
  }

  const rejected: [string, string][] = [
    ["Card.Moved", "uppercase"],
    ["card..moved", "empty segment"],
    [".moved", "leading dot"],
    ["card.", "trailing dot"],
    ["", "empty string"],
    ["1card", "leading digit"],
    ["card_moved", "underscore"],
    ["x".repeat(65), "65 characters"],
  ];
  for (const [name, reason] of rejected) {
    it(`rejects ${reason}`, () => {
      assert.equal(pluginEventNameSchema.safeParse(name).success, false);
    });
  }
});

describe("plugin.event realtime event", () => {
  it("parses a valid payload unchanged", () => {
    assert.deepEqual(realtimeEventSchema.parse(valid), valid);
  });

  it("accepts data at the byte limit and rejects one byte over", () => {
    const overhead = JSON.stringify({ v: "" }).length;
    const atLimit = { ...valid, data: { v: "x".repeat(EMBED_DATA_MAX_BYTES - overhead) } };
    const overLimit = { ...valid, data: { v: "x".repeat(EMBED_DATA_MAX_BYTES - overhead + 1) } };

    assert.equal(realtimeEventSchema.safeParse(atLimit).success, true);
    assert.equal(realtimeEventSchema.safeParse(overLimit).success, false);
  });

  it("counts bytes, not characters", () => {
    const multibyte = { ...valid, data: { v: "é".repeat(EMBED_DATA_MAX_BYTES / 2) } };

    assert.equal(realtimeEventSchema.safeParse(multibyte).success, false);
  });

  for (const data of [[], "text", null, 1]) {
    it(`rejects non-object data ${JSON.stringify(data)}`, () => {
      assert.equal(realtimeEventSchema.safeParse({ ...valid, data }).success, false);
    });
  }

  it("rejects an invalid event name", () => {
    assert.equal(realtimeEventSchema.safeParse({ ...valid, event: "Card.Moved" }).success, false);
  });

  it("rejects a missing room id or plugin id", () => {
    const { roomId: _roomId, ...withoutRoom } = valid;
    const { pluginId: _pluginId, ...withoutPlugin } = valid;

    assert.equal(realtimeEventSchema.safeParse(withoutRoom).success, false);
    assert.equal(realtimeEventSchema.safeParse(withoutPlugin).success, false);
  });
});
