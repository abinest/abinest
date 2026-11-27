import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createGroupRoomSchema,
  directoryQuerySchema,
  directorySchema,
  renameGroupRoomSchema,
  roomParticipantSchema,
} from "../../src/rooms/room.schema";

const person = { id: "u2", email: "bora@example.com", name: "Bora", avatarUpdatedAt: null };

const cursor = {
  hiddenAt: null,
  lastReadAt: null,
  unreadCount: 0,
  lastReadSequence: 0,
  mutedAt: null,
  leftAt: null,
};

describe("createGroupRoomSchema", () => {
  it("stores a missing name as null", () => {
    assert.deepEqual(createGroupRoomSchema.parse({ userIds: ["u2", "u3"] }), {
      name: null,
      userIds: ["u2", "u3"],
    });
  });

  it("stores a blank name as null", () => {
    assert.equal(createGroupRoomSchema.parse({ name: "   ", userIds: ["u2", "u3"] }).name, null);
  });

  it("trims a given name", () => {
    assert.equal(
      createGroupRoomSchema.parse({ name: "  Sprint ", userIds: ["u2", "u3"] }).name,
      "Sprint",
    );
  });

  it("rejects a name over 120 characters", () => {
    const result = createGroupRoomSchema.safeParse({
      name: "a".repeat(121),
      userIds: ["u2", "u3"],
    });
    assert.equal(result.success, false);
  });

  it("rejects fewer than two or duplicate users", () => {
    assert.equal(createGroupRoomSchema.safeParse({ userIds: ["u2"] }).success, false);
    assert.equal(createGroupRoomSchema.safeParse({ userIds: ["u2", "u2"] }).success, false);
  });

  it("accepts many users", () => {
    const userIds = Array.from({ length: 60 }, (_, index) => `u${index + 2}`);
    assert.equal(createGroupRoomSchema.parse({ userIds }).userIds.length, 60);
  });

  it("rejects a slug or kind", () => {
    assert.equal(
      createGroupRoomSchema.safeParse({ userIds: ["u2", "u3"], kind: "GROUP" }).success,
      false,
    );
  });
});

describe("renameGroupRoomSchema", () => {
  it("accepts null and blank as a cleared name", () => {
    assert.deepEqual(renameGroupRoomSchema.parse({ name: null }), { name: null });
    assert.deepEqual(renameGroupRoomSchema.parse({ name: "  " }), { name: null });
  });

  it("requires the name key", () => {
    assert.equal(renameGroupRoomSchema.safeParse({}).success, false);
  });

  it("rejects extra fields", () => {
    assert.equal(renameGroupRoomSchema.safeParse({ name: "Release", slug: "x" }).success, false);
  });
});

describe("directorySchema", () => {
  it("parses private and group rooms in one directRooms list", () => {
    const directory = directorySchema.parse({
      projects: [],
      directRooms: [
        { id: "r1", kind: "PRIVATE", ...cursor, otherUser: person, participants: [person] },
        {
          id: "r2",
          kind: "GROUP",
          name: "Bora, Cem",
          customName: null,
          slug: "group",
          ...cursor,
          participants: [person],
        },
      ],
    });

    assert.deepEqual(
      directory.directRooms.map((room) => room.kind),
      ["PRIVATE", "GROUP"],
    );
  });

  it("rejects a group item without customName", () => {
    const result = directorySchema.safeParse({
      projects: [],
      directRooms: [
        { id: "r2", kind: "GROUP", name: "Sprint", slug: "sprint", ...cursor, participants: [] },
      ],
    });
    assert.equal(result.success, false);
  });
});

describe("directoryQuerySchema", () => {
  it("defaults to excluding hidden rooms", () => {
    assert.deepEqual(directoryQuerySchema.parse({}), { includeHidden: false });
    assert.deepEqual(directoryQuerySchema.parse({ includeHidden: "false" }), {
      includeHidden: false,
    });
  });

  it("reads true", () => {
    assert.deepEqual(directoryQuerySchema.parse({ includeHidden: "true" }), {
      includeHidden: true,
    });
  });

  it("rejects any other value", () => {
    for (const includeHidden of ["1", "yes", ""]) {
      assert.equal(directoryQuerySchema.safeParse({ includeHidden }).success, false);
    }
  });
});

describe("directory room leftAt", () => {
  it("is required on direct room items", () => {
    const { leftAt: _leftAt, ...withoutLeftAt } = cursor;
    const result = directorySchema.safeParse({
      projects: [],
      directRooms: [
        { id: "r1", kind: "PRIVATE", ...withoutLeftAt, otherUser: person, participants: [person] },
      ],
    });
    assert.equal(result.success, false);
  });
});

describe("roomParticipantSchema", () => {
  it("drops a role a caller still sends", () => {
    const parsed = roomParticipantSchema.parse({
      userId: "u2",
      email: "bora@example.com",
      name: "Bora",
      avatarUpdatedAt: null,
      role: "OWNER",
    });
    assert.equal("role" in parsed, false);
  });
});
