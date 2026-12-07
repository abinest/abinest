import { groupDisplayName, storedRoomName, toRoom } from "../../src/rooms/rooms.mapper";

function row(userId: string, name: string | null, email = `${userId}@example.com`) {
  return { userId, user: { id: userId, email, name, avatarUpdatedAt: null } };
}

describe("groupDisplayName", () => {
  const ada = row("user-a", "Ada");
  const bora = row("user-b", "Bora");
  const cem = row("user-c", "Cem");
  const deniz = row("user-d", "Deniz");

  it("returns a stored name unchanged", () => {
    expect(groupDisplayName("Sprint", [ada, bora, cem], "user-a")).toBe("Sprint");
  });

  it("lists the other participants in roster order", () => {
    expect(groupDisplayName(null, [deniz, cem, ada, bora], "user-a")).toBe("Bora, Cem, Deniz");
  });

  it("shows three labels and counts the rest", () => {
    const people = [ada, bora, cem, deniz, row("user-e", "Ece"), row("user-f", "Fikret")];
    expect(groupDisplayName(null, people, "user-a")).toBe("Bora, Cem, Deniz +2");
  });

  it("depends on who is asking", () => {
    expect(groupDisplayName(null, [ada, bora, cem], "user-b")).toBe("Ada, Cem");
  });

  it("uses the email for a blank or missing name and orders null names last", () => {
    const blank = row("user-x", "  ", "x@example.com");
    const unnamed = row("user-y", null, "y@example.com");
    expect(groupDisplayName(null, [unnamed, ada, blank], "user-a")).toBe(
      "x@example.com, y@example.com",
    );
  });

  it("falls back to the caller when nobody else remains", () => {
    expect(groupDisplayName(null, [ada], "user-a")).toBe("Ada");
  });
});

describe("storedRoomName", () => {
  it("returns a stored name", () => {
    expect(storedRoomName({ id: "room-1", name: "Genel" })).toBe("Genel");
  });

  it("rejects a missing name outside groups", () => {
    expect(() => storedRoomName({ id: "room-1", name: null })).toThrow();
  });
});

describe("toRoom plugin identity", () => {
  const createdAt = new Date("2026-12-07T10:00:00.000Z");
  const cursor = {
    unreadCount: 0,
    lastReadSequence: 0,
    lastReadAt: null,
    hiddenAt: null,
    mutedAt: null,
  };
  const chat = {
    id: "room-1",
    name: "Roadmap",
    slug: "roadmap",
    kind: "CHAT" as const,
    pluginId: null,
    pluginRoomType: null,
    workspaceId: "ws-1",
    archivedAt: null,
    lastMessageSequence: 0,
    createdAt,
    updatedAt: createdAt,
    workspace: { project: { slug: "xxx" } },
    participants: [row("user-a", "Ada")],
  };

  it("names the plugin type of a plugin room and lists nobody", () => {
    const room = { ...chat, kind: "PLUGIN" as const, pluginId: "board-plugin" };

    expect(toRoom({ ...room, pluginRoomType: "board" }, "user-a", cursor)).toMatchObject({
      kind: "PLUGIN",
      plugin: { id: "board-plugin", type: "board" },
      participants: [],
      customName: null,
      name: "Roadmap",
    });
  });

  it("gives a chat room a null plugin and keeps its participants", () => {
    const mapped = toRoom(chat, "user-a", cursor);

    expect(mapped.plugin).toBeNull();
    expect(mapped.participants).toHaveLength(1);
  });

  it("rejects a plugin room without its identity", () => {
    expect(() => toRoom({ ...chat, kind: "PLUGIN" }, "user-a", cursor)).toThrow();
  });
});
