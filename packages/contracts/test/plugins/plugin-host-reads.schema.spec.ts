import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  pluginLookupIdSchema,
  pluginMemberPageSchema,
  pluginMemberSchema,
  pluginPageInputSchema,
  pluginProjectSchema,
  pluginRoomSchema,
  pluginUserIdsSchema,
  pluginUserPageSchema,
  pluginUserSchema,
  pluginUserSearchQuerySchema,
} from "../../src/plugins/plugin-host-reads.schema";

const user = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  avatarUpdatedAt: null,
  bot: false,
};

describe("pluginUserSchema", () => {
  it("accepts a regular user", () => {
    assert.deepEqual(pluginUserSchema.parse(user), user);
  });

  it("accepts a persona with a null name and an avatar time", () => {
    const persona = {
      ...user,
      name: null,
      avatarUpdatedAt: "2026-12-09T10:00:00.000Z",
      bot: true,
    };
    assert.deepEqual(pluginUserSchema.parse(persona), persona);
  });

  it("rejects an extra field", () => {
    assert.equal(pluginUserSchema.safeParse({ ...user, role: "USER" }).success, false);
  });
});

describe("pluginMemberSchema", () => {
  it("accepts a user with a membership role", () => {
    const member = { ...user, role: "ADMIN" };
    assert.deepEqual(pluginMemberSchema.parse(member), member);
  });

  it("rejects an unknown role", () => {
    assert.equal(pluginMemberSchema.safeParse({ ...user, role: "OWNER" }).success, false);
  });

  it("rejects an extra field", () => {
    const member = { ...user, role: "MEMBER", joinedAt: "2026-12-09T10:00:00.000Z" };
    assert.equal(pluginMemberSchema.safeParse(member).success, false);
  });
});

describe("pluginProjectSchema", () => {
  const project = { id: "p1", name: "Acme", slug: "acme", description: null };

  it("accepts a project without a description", () => {
    assert.deepEqual(pluginProjectSchema.parse(project), project);
  });

  it("rejects an extra field", () => {
    assert.equal(pluginProjectSchema.safeParse({ ...project, createdAt: "x" }).success, false);
  });
});

describe("pluginRoomSchema", () => {
  const chat = {
    id: "r1",
    kind: "CHAT",
    name: "general",
    archived: false,
    projectId: "p1",
    plugin: null,
  };

  it("accepts a chat room", () => {
    assert.deepEqual(pluginRoomSchema.parse(chat), chat);
  });

  it("accepts an unnamed group room without a project", () => {
    const group = { ...chat, id: "g1", kind: "GROUP", name: null, projectId: null };
    assert.deepEqual(pluginRoomSchema.parse(group), group);
  });

  it("accepts a plugin room", () => {
    const room = {
      ...chat,
      id: "r5",
      kind: "PLUGIN",
      plugin: { id: "board-plugin", type: "board" },
    };
    assert.deepEqual(pluginRoomSchema.parse(room), room);
  });

  it("rejects an extra field", () => {
    assert.equal(pluginRoomSchema.safeParse({ ...chat, workspaceId: "w1" }).success, false);
  });
});

describe("pluginUserIdsSchema", () => {
  it("accepts 1 and 100 ids", () => {
    assert.equal(pluginUserIdsSchema.safeParse(["u1"]).success, true);
    assert.equal(
      pluginUserIdsSchema.safeParse(Array.from({ length: 100 }, (_, i) => `u${i}`)).success,
      true,
    );
  });

  it("rejects 0 and 101 ids", () => {
    assert.equal(pluginUserIdsSchema.safeParse([]).success, false);
    assert.equal(
      pluginUserIdsSchema.safeParse(Array.from({ length: 101 }, (_, i) => `u${i}`)).success,
      false,
    );
  });

  it("rejects an empty or non-string id", () => {
    assert.equal(pluginUserIdsSchema.safeParse([""]).success, false);
    assert.equal(pluginUserIdsSchema.safeParse([1]).success, false);
  });
});

describe("pluginUserSearchQuerySchema", () => {
  it("trims the query", () => {
    assert.equal(pluginUserSearchQuerySchema.parse("  ada "), "ada");
  });

  it("rejects a 1-character trimmed query", () => {
    assert.equal(pluginUserSearchQuerySchema.safeParse(" a ").success, false);
  });

  it("rejects a 121-character query", () => {
    assert.equal(pluginUserSearchQuerySchema.safeParse("a".repeat(121)).success, false);
  });
});

describe("pluginLookupIdSchema", () => {
  it("rejects an empty id", () => {
    assert.equal(pluginLookupIdSchema.safeParse("").success, false);
  });
});

describe("pluginPageInputSchema", () => {
  it("defaults limit to 50", () => {
    assert.deepEqual(pluginPageInputSchema.parse({}), { limit: 50 });
  });

  it("keeps a cursor and a limit", () => {
    assert.deepEqual(pluginPageInputSchema.parse({ cursor: "c1", limit: 100 }), {
      cursor: "c1",
      limit: 100,
    });
  });

  it("rejects limit 0, 101 and a fraction", () => {
    assert.equal(pluginPageInputSchema.safeParse({ limit: 0 }).success, false);
    assert.equal(pluginPageInputSchema.safeParse({ limit: 101 }).success, false);
    assert.equal(pluginPageInputSchema.safeParse({ limit: 1.5 }).success, false);
  });

  it("rejects a string limit and an empty cursor", () => {
    assert.equal(pluginPageInputSchema.safeParse({ limit: "10" }).success, false);
    assert.equal(pluginPageInputSchema.safeParse({ cursor: "" }).success, false);
  });
});

describe("plugin page schemas", () => {
  it("accept a user page and a member page", () => {
    const userPage = { data: [user], nextCursor: "c1", hasMore: true };
    const memberPage = { data: [{ ...user, role: "MEMBER" }], nextCursor: null, hasMore: false };
    assert.deepEqual(pluginUserPageSchema.parse(userPage), userPage);
    assert.deepEqual(pluginMemberPageSchema.parse(memberPage), memberPage);
  });
});
