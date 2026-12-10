import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PLUGIN_EVENT_DATA_MAX_BYTES,
  pluginChannelAckSchema,
  pluginChannelKeySchema,
  pluginChannelNameSchema,
  pluginChannelRoomIdSchema,
  pluginChannelSubscribeSchema,
  pluginChannelUnsubscribeSchema,
  pluginEventDataSchema,
  pluginEventNameSchema,
  realtimeEventSchema,
} from "../../src";

const address = { pluginId: "poker-plugin", channel: "session", roomId: "r1", key: "s1" };

const channelEvent = {
  type: "plugin.channel.event",
  ...address,
  event: "vote.cast",
  data: { voterCount: 3 },
};

const endedEvent = { type: "plugin.channel.ended", ...address, reason: "kicked" };

describe("plugin event name", () => {
  for (const name of ["card.moved", "moved", "card-moved", "a.b.c", "x".repeat(64)]) {
    it(`accepts ${name.length > 20 ? `a ${name.length}-character name` : name}`, () => {
      assert.equal(pluginEventNameSchema.safeParse(name).success, true);
    });
  }

  const rejected: [string, string][] = [
    ["Card.Moved", "uppercase"],
    ["Card:Moved", "colon"],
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

describe("plugin channel grammars", () => {
  const cases = [
    {
      label: "channel name",
      schema: pluginChannelNameSchema,
      accepted: ["a", "cards", "card-room-2", "x".repeat(32)],
      rejected: ["", "Cards", "1cards", "-cards", "card_room", "a:b", "x".repeat(33)],
    },
    {
      label: "key",
      schema: pluginChannelKeySchema,
      accepted: ["s", "S_1-a", "x".repeat(128)],
      rejected: ["", "a:b", "a b", "a.b", "x".repeat(129)],
    },
    {
      label: "room id",
      schema: pluginChannelRoomIdSchema,
      accepted: ["r", "cm3x_R-1", "x".repeat(64)],
      rejected: ["", "a:b", "a b", "a.b", "x".repeat(65)],
    },
  ];

  for (const { label, schema, accepted, rejected } of cases) {
    it(`accepts a valid ${label}`, () => {
      for (const value of accepted) {
        assert.equal(schema.safeParse(value).success, true, value);
      }
    });

    it(`rejects an invalid ${label}`, () => {
      for (const value of rejected) {
        assert.equal(schema.safeParse(value).success, false, value);
      }
    });
  }
});

describe("pluginEventDataSchema", () => {
  const overhead = JSON.stringify({ v: "" }).length;

  it("accepts data at the byte limit and rejects one byte over", () => {
    const atLimit = { v: "x".repeat(PLUGIN_EVENT_DATA_MAX_BYTES - overhead) };
    const overLimit = { v: "x".repeat(PLUGIN_EVENT_DATA_MAX_BYTES - overhead + 1) };

    assert.equal(pluginEventDataSchema.safeParse(atLimit).success, true);
    assert.equal(pluginEventDataSchema.safeParse(overLimit).success, false);
  });

  it("counts UTF-8 bytes, not characters", () => {
    const twoByteChars = Math.floor((PLUGIN_EVENT_DATA_MAX_BYTES - overhead) / 2);

    assert.equal(pluginEventDataSchema.safeParse({ v: "ş".repeat(twoByteChars) }).success, true);
    assert.equal(
      pluginEventDataSchema.safeParse({ v: "ş".repeat(twoByteChars + 1) }).success,
      false,
    );
  });

  it("rejects non-object and non-JSON data", () => {
    for (const data of [[1, 2], "text", null, 1, { at: new Date() }]) {
      assert.equal(pluginEventDataSchema.safeParse(data).success, false);
    }
  });
});

describe("plugin channel socket messages", () => {
  const schemas = [
    ["subscribe", pluginChannelSubscribeSchema],
    ["unsubscribe", pluginChannelUnsubscribeSchema],
  ] as const;

  for (const [label, schema] of schemas) {
    it(`parses a ${label} payload with and without a target`, () => {
      const bare = { pluginId: "poker-plugin", channel: "session" };

      assert.deepEqual(schema.parse(address), address);
      assert.deepEqual(schema.parse(bare), bare);
    });

    it(`rejects a bad ${label} payload`, () => {
      const payloads = [
        { ...address, pluginId: "Poker:Plugin" },
        { ...address, channel: "a:b" },
        { ...address, roomId: "a:b" },
        { ...address, key: "" },
        { ...address, roomId: null },
        { ...address, userId: "u1" },
      ];
      for (const payload of payloads) {
        assert.equal(schema.safeParse(payload).success, false, JSON.stringify(payload));
      }
    });
  }

  it("accepts a grant and both refusal reasons", () => {
    for (const ack of [
      { ok: true },
      { ok: false, reason: "denied" },
      { ok: false, reason: "unavailable" },
    ]) {
      assert.deepEqual(pluginChannelAckSchema.parse(ack), ack);
    }
  });

  it("rejects an unknown or missing reason and a reason on a grant", () => {
    for (const ack of [
      { ok: false, reason: "kicked" },
      { ok: false },
      { ok: true, reason: "denied" },
    ]) {
      assert.equal(pluginChannelAckSchema.safeParse(ack).success, false);
    }
  });
});

describe("plugin channel realtime events", () => {
  it("parses an event and an ended notice unchanged", () => {
    assert.deepEqual(realtimeEventSchema.parse(channelEvent), channelEvent);
    assert.deepEqual(realtimeEventSchema.parse(endedEvent), endedEvent);
  });

  it("accepts a null room id and key", () => {
    for (const event of [channelEvent, endedEvent]) {
      const bare = { ...event, roomId: null, key: null };

      assert.deepEqual(realtimeEventSchema.parse(bare), bare);
    }
  });

  it("requires the room id and key fields", () => {
    for (const event of [channelEvent, endedEvent]) {
      const { roomId: _roomId, ...withoutRoom } = event;
      const { key: _key, ...withoutKey } = event;

      assert.equal(realtimeEventSchema.safeParse(withoutRoom).success, false);
      assert.equal(realtimeEventSchema.safeParse(withoutKey).success, false);
    }
  });

  it("rejects an invalid event name or oversized data", () => {
    const big = { v: "x".repeat(PLUGIN_EVENT_DATA_MAX_BYTES) };

    assert.equal(
      realtimeEventSchema.safeParse({ ...channelEvent, event: "Vote:Cast" }).success,
      false,
    );
    assert.equal(realtimeEventSchema.safeParse({ ...channelEvent, data: big }).success, false);
  });

  it("accepts every ended reason and no other", () => {
    for (const reason of ["kicked", "closed", "revoked", "unavailable"]) {
      assert.equal(realtimeEventSchema.safeParse({ ...endedEvent, reason }).success, true);
    }
    assert.equal(realtimeEventSchema.safeParse({ ...endedEvent, reason: "denied" }).success, false);
  });
});
