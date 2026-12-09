import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { type Directory } from "@abinest/contracts";

import { applyRoomMute } from "../../src/lib/room-mute.ts";

function directory(): Directory {
  return {
    projects: [
      {
        id: "p",
        name: "P",
        slug: "p",
        membershipRole: "MEMBER",
        workspaces: [
          {
            id: "w",
            name: "W",
            slug: "w",
            position: 0,
            rooms: [
              {
                id: "chat-1",
                name: "Chat",
                slug: "chat",
                kind: "CHAT",
                plugin: null,
                position: 0,
                archivedAt: null,
                unreadCount: 2,
                lastReadSequence: 1,
                mutedAt: null,
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          },
        ],
      },
    ],
    directRooms: [
      {
        id: "priv-1",
        kind: "PRIVATE",
        hiddenAt: null,
        lastReadAt: null,
        unreadCount: 1,
        lastReadSequence: 0,
        mutedAt: null,
        leftAt: null,
        otherUser: {
          id: "u2",
          email: "b@example.com",
          name: "B",
          avatarUpdatedAt: null,
        },
        participants: [],
      },
    ],
  };
}

describe("applyRoomMute", () => {
  it("sets mutedAt on the matching directory room and leaves hide fields alone", () => {
    const next = applyRoomMute(directory(), "chat-1", "2026-05-01T00:00:00.000Z");
    const room = next.projects[0]?.workspaces[0]?.rooms[0];
    assert.equal(room?.mutedAt, "2026-05-01T00:00:00.000Z");
    assert.equal(room.unreadCount, 2);
    assert.equal(next.directRooms[0]?.hiddenAt, null);
    assert.equal(next.directRooms[0].mutedAt, null);

    const cleared = applyRoomMute(next, "priv-1", null);
    assert.equal(cleared.directRooms[0]?.mutedAt, null);
    assert.equal(cleared.projects[0]?.workspaces[0]?.rooms[0]?.mutedAt, "2026-05-01T00:00:00.000Z");
  });
});
