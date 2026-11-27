import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EMBED_DATA_MAX_BYTES,
  embedDataSchema,
  messageEmbedSchema,
  messageSchema,
} from "../../src/messages/message.schema";
import {
  messageCreatedEventSchema,
  messageUpdatedEventSchema,
  pluginEmbedUpdatedEventSchema,
  realtimeEventSchema,
} from "../../src/realtime/realtime.schema";

function dataOfBytes(bytes: number): Record<string, string> {
  // `{"a":"…"}` adds 8 bytes around the value.
  return { a: "x".repeat(bytes - 8) };
}

const embed = { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81" };

const message = {
  id: "m1",
  roomId: "r1",
  parentId: null,
  title: null,
  body: "Lunch? <plugin:cm3x>",
  sequence: 1,
  lastActivityAt: "2026-01-02T00:00:00.000Z",
  kind: "USER",
  systemEvent: null,
  author: { id: "u", email: "u@example.com", name: "U", avatarUpdatedAt: null },
  subject: null,
  call: null,
  mentions: [],
  replyTo: null,
  attachments: [],
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  editedAt: null,
  embeds: [embed],
};

describe("embedDataSchema", () => {
  it("accepts data at the byte cap and rejects one byte more", () => {
    assert.equal(embedDataSchema.safeParse(dataOfBytes(EMBED_DATA_MAX_BYTES)).success, true);
    assert.equal(embedDataSchema.safeParse(dataOfBytes(EMBED_DATA_MAX_BYTES + 1)).success, false);
  });

  it("counts multi-byte characters by their UTF-8 length", () => {
    // "ş" is 2 bytes, so 2100 of them exceed the cap while 2100 characters would not.
    assert.equal(embedDataSchema.safeParse({ a: "ş".repeat(2100) }).success, false);
    assert.equal(embedDataSchema.safeParse({ a: "ş".repeat(2000) }).success, true);
  });

  it("rejects array and non-JSON data", () => {
    assert.equal(embedDataSchema.safeParse([1, 2]).success, false);
    assert.equal(embedDataSchema.safeParse({ at: new Date() }).success, false);
    assert.equal(embedDataSchema.safeParse(null).success, false);
  });
});

describe("messageEmbedSchema", () => {
  it("accepts a valid embed", () => {
    assert.equal(messageEmbedSchema.safeParse(embed).success, true);
  });

  it("rejects a bad kind, ref and plugin id", () => {
    assert.equal(messageEmbedSchema.safeParse({ ...embed, kind: "Poll" }).success, false);
    assert.equal(messageEmbedSchema.safeParse({ ...embed, ref: "a b" }).success, false);
    assert.equal(
      messageEmbedSchema.safeParse({ ...embed, pluginId: "Poll_Plugin" }).success,
      false,
    );
  });
});

describe("messageSchema embeds", () => {
  it("accepts a message with and without embeds", () => {
    assert.equal(messageSchema.safeParse(message).success, true);
    assert.equal(messageSchema.safeParse({ ...message, embeds: [] }).success, true);
  });

  it("requires the embeds key", () => {
    const { embeds: _embeds, ...rest } = message;
    assert.equal(messageSchema.safeParse(rest).success, false);
  });

  it("carries embeds through message events", () => {
    const created = messageCreatedEventSchema.parse({
      type: "message.created",
      roomId: "r1",
      threadId: null,
      threadLastActivityAt: null,
      message,
    });
    const updated = messageUpdatedEventSchema.parse({
      type: "message.updated",
      roomId: "r1",
      message,
    });
    assert.deepEqual(created.message.embeds, [embed]);
    assert.deepEqual(updated.message.embeds, [embed]);
  });
});

describe("pluginEmbedUpdatedEventSchema", () => {
  const event = {
    type: "plugin.embed.updated",
    roomId: "r1",
    embedId: "cm3x",
    pluginId: "poll-plugin",
    kind: "poll",
    data: { revision: 3, voterCount: 3 },
  };

  it("parses an embed update and is part of the realtime union", () => {
    assert.equal(pluginEmbedUpdatedEventSchema.safeParse(event).success, true);
    assert.equal(realtimeEventSchema.safeParse(event).success, true);
  });

  it("rejects oversized or array data", () => {
    const big = dataOfBytes(EMBED_DATA_MAX_BYTES + 1);
    assert.equal(pluginEmbedUpdatedEventSchema.safeParse({ ...event, data: big }).success, false);
    assert.equal(pluginEmbedUpdatedEventSchema.safeParse({ ...event, data: [1] }).success, false);
  });
});
