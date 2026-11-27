import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createChatMessageSchema, messageSchema } from "../../src/messages/message.schema";

const ada = { id: "u1", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null };
const cem = { id: "u3", email: "cem@example.com", name: "Cem", avatarUpdatedAt: null };

const systemMessage = {
  id: "m1",
  roomId: "r1",
  parentId: null,
  title: null,
  body: "",
  sequence: 2,
  lastActivityAt: "2026-01-02T00:00:00.000Z",
  kind: "SYSTEM",
  systemEvent: "PARTICIPANT_ADDED",
  author: ada,
  subject: cem,
  call: null,
  mentions: [],
  replyTo: null,
  attachments: [],
  createdAt: "2026-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  editedAt: null,
  embeds: [],
};

describe("messageSchema kind", () => {
  it("accepts a system message with a subject", () => {
    assert.equal(messageSchema.safeParse(systemMessage).success, true);
  });

  it("accepts a system message whose subject was deleted", () => {
    assert.equal(messageSchema.safeParse({ ...systemMessage, subject: null }).success, true);
  });

  it("rejects an unknown kind or event", () => {
    assert.equal(messageSchema.safeParse({ ...systemMessage, kind: "BOT" }).success, false);
    assert.equal(
      messageSchema.safeParse({ ...systemMessage, systemEvent: "GROUP_DELETED" }).success,
      false,
    );
  });

  it("accepts a call message with and without its call summary", () => {
    const callMessage = { ...systemMessage, systemEvent: "CALL", subject: null };
    const call = {
      id: "c1",
      outcome: "COMPLETED",
      callerId: "u1",
      answeredAt: "2026-01-02T00:00:05.000Z",
      endedAt: "2026-01-02T00:04:17.000Z",
    };
    assert.deepEqual(messageSchema.parse({ ...callMessage, call }).call, call);
    assert.equal(messageSchema.safeParse(callMessage).success, true);
  });

  it("requires the call key", () => {
    const { call: _call, ...rest } = systemMessage;
    assert.equal(messageSchema.safeParse(rest).success, false);
  });

  it("requires kind, systemEvent and subject keys", () => {
    const { kind: _kind, systemEvent: _event, subject: _subject, ...rest } = systemMessage;
    assert.equal(messageSchema.safeParse(rest).success, false);
  });
});

describe("createChatMessageSchema", () => {
  it("rejects a client-sent kind or systemEvent", () => {
    assert.equal(createChatMessageSchema.safeParse({ body: "hi", kind: "SYSTEM" }).success, false);
    assert.equal(
      createChatMessageSchema.safeParse({ body: "hi", systemEvent: "GROUP_CREATED" }).success,
      false,
    );
  });
});
