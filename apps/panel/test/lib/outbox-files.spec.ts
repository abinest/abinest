import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type MessageCreatedEvent } from "@abinest/contracts";

import {
  canEnqueueBody,
  chatCreatePayload,
  parseOutboxFileIds,
  parseOutboxFiles,
  persistedOutboxFiles,
  sameFileIds,
} from "../../src/lib/outbox-files.ts";
import { matchesInFlight } from "../../src/stores/outbox-match.ts";

function event(fileIds: string[]): MessageCreatedEvent {
  return {
    type: "message.created",
    roomId: "room-1",
    threadId: null,
    threadLastActivityAt: null,
    message: {
      id: "msg-1",
      roomId: "room-1",
      parentId: null,
      title: "",
      body: "",
      sequence: 1,
      lastActivityAt: "2026-01-02T00:00:00.000Z",
      kind: "USER",
      systemEvent: null,
      subject: null,
      call: null,
      author: {
        id: "user-a",
        email: "a@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
      },
      mentions: [],
      replyTo: null,
      attachments: fileIds.map((id) => ({
        id,
        originalName: `${id}.png`,
        mimeType: "image/png",
        byteSize: 4,
        createdAt: "2026-01-02T00:00:00.000Z",
      })),
      createdAt: "2026-01-02T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      editedAt: null,
      embeds: [],
    },
  };
}

describe("outbox file ids", () => {
  it("allows a file-only chat into the outbox and keeps ids on retry", () => {
    assert.equal(canEnqueueBody("", ["file-1"]), true);
    assert.equal(canEnqueueBody("", []), false);
    const first = chatCreatePayload({ body: "", parentId: null, fileIds: ["file-1"] });
    const retry = chatCreatePayload({ body: "", parentId: null, fileIds: ["file-1"] });
    assert.deepEqual(retry, first);
    assert.deepEqual(retry.fileIds, ["file-1"]);
  });

  it("keeps failed file ids and drops preview urls", () => {
    const stored = persistedOutboxFiles([
      {
        id: "file-1",
        originalName: "shot.png",
        mimeType: "image/png",
        byteSize: 4,
        previewUrl: "blob:local",
      },
    ]);
    const raw = JSON.stringify({ fileIds: ["file-1"], files: stored });
    const parsed = JSON.parse(raw) as { fileIds: unknown; files: unknown };
    assert.deepEqual(parseOutboxFileIds(parsed.fileIds), ["file-1"]);
    assert.equal(parseOutboxFiles(parsed.files)[0]?.previewUrl, null);
    assert.equal(parseOutboxFiles(parsed.files)[0]?.byteSize, 4);
    assert.equal(raw.includes("blob:local"), false);
  });

  it("does not treat two empty-body sends as the same in-flight message", () => {
    const left = {
      status: "sending" as const,
      roomId: "room-1",
      kind: "chat" as const,
      threadId: null,
      parentId: null,
      title: null,
      body: "",
      fileIds: ["file-a"],
    };
    const right = { ...left, fileIds: ["file-b"] };
    assert.equal(matchesInFlight(left, event(["file-a"]), "user-a"), true);
    assert.equal(matchesInFlight(right, event(["file-a"]), "user-a"), false);
    assert.equal(sameFileIds(["file-a"], ["file-a", "file-b"]), false);
  });

  it("does not settle an in-flight send with a system message", () => {
    const item = {
      status: "sending" as const,
      roomId: "room-1",
      kind: "chat" as const,
      threadId: null,
      parentId: null,
      title: null,
      body: "Release",
      fileIds: [],
    };
    const sent = event([]);
    sent.message.body = "Release";
    const renamed: MessageCreatedEvent = {
      ...sent,
      message: { ...sent.message, kind: "SYSTEM", systemEvent: "GROUP_RENAMED" },
    };
    assert.equal(matchesInFlight(item, sent, "user-a"), true);
    assert.equal(matchesInFlight(item, renamed, "user-a"), false);
  });
});
