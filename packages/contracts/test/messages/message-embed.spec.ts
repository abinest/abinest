import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { messageEmbedSchema, messageSchema } from "../../src/messages/message.schema";
import {
  messageCreatedEventSchema,
  messageUpdatedEventSchema,
} from "../../src/realtime/realtime.schema";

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
