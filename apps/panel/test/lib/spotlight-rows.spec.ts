import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type SearchFileItem } from "@abinest/contracts";

import {
  filePermalink,
  fileSecondLine,
  spotlightKeyboardRows,
} from "../../src/lib/spotlight-rows.ts";

const file = (id: string, messageId: string, preview: string): SearchFileItem => ({
  id,
  originalName: `${id}.pdf`,
  messageId,
  preview,
  room: { id: "room-1", name: "general", kind: "CHAT" },
});

describe("spotlight file rows", () => {
  it("places file rows after people, rooms, and messages", () => {
    const rows = spotlightKeyboardRows({
      people: [
        {
          id: "user-1",
          email: "ada@example.com",
          name: "Ada",
          avatarUpdatedAt: null,
          privateRoomId: null,
        },
      ],
      rooms: [
        {
          id: "room-1",
          name: "general",
          kind: "CHAT",
          plugin: null,
          archivedAt: null,
        },
      ],
      messages: [
        {
          id: "msg-1",
          roomId: "room-1",
          parentId: null,
          title: null,
          bodyPreview: "hello",
          createdAt: "2026-03-01T00:00:00.000Z",
          room: { id: "room-1", name: "general", kind: "CHAT" },
          author: {
            id: "user-2",
            email: "bob@example.com",
            name: "Bob",
            avatarUpdatedAt: null,
          },
        },
      ],
      files: [file("file-1", "msg-reply", "Launch plan")],
    });
    assert.deepEqual(
      rows.map((row) => row.kind),
      ["person", "room", "message", "file"],
    );
    assert.equal(rows[3]?.kind, "file");
  });

  it("shows the room name, and the preview when it is non-empty", () => {
    assert.equal(fileSecondLine(file("file-1", "msg-1", "Launch plan")), "general · Launch plan");
    assert.equal(fileSecondLine(file("file-2", "msg-2", "")), "general");
  });

  it("opens a reply attachment with the reply id", () => {
    const route = filePermalink(file("file-reply", "msg-reply", "Launch plan"));
    assert.deepEqual(route, {
      name: "room-message",
      params: { roomId: "room-1", messageId: "msg-reply" },
    });
  });
});
