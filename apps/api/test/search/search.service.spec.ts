import {
  SEARCH_MIN_QUERY_LENGTH,
  globalSearchQuerySchema,
  globalSearchResponseSchema,
  searchPersonItemSchema,
  searchRoomItemSchema,
} from "@abinest/contracts";

import { createCsrfToken } from "../../src/auth/csrf";
import { type AppConfigService } from "../../src/config/app-config.service";
import { PluginEmbedsService } from "../../src/plugin-embeds/plugin-embeds.service";
import { type PrismaService } from "../../src/prisma/prisma.service";
import { encodeSearchCursor } from "../../src/search/search-cursor";
import { SearchService } from "../../src/search/search.service";
import { mockDeriveKey } from "../config/mock-derive-key";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

type QueryCall = [readonly string[], ...unknown[]];

describe("SearchService", () => {
  const $queryRaw = jest.fn<Promise<unknown>, QueryCall>();
  const findMany = jest.fn();
  const mentionFindMany = jest.fn();
  const embedFindMany = jest.fn();
  const roomFindMany = jest.fn();
  const prisma = {
    $queryRaw,
    roomParticipant: { findMany },
    room: { findMany: roomFindMany },
    messageMention: { findMany: mentionFindMany },
    pluginEmbed: { findMany: embedFindMany },
  } as unknown as PrismaService;
  const config = { deriveKey: mockDeriveKey("unit-test-secret") } as unknown as AppConfigService;
  const service = new SearchService(prisma, config, new PluginEmbedsService(prisma));

  beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([]);
    mentionFindMany.mockResolvedValue([]);
    embedFindMany.mockResolvedValue([]);
    roomFindMany.mockResolvedValue([]);
  });

  function only(section: "messages" | "files") {
    return globalSearchQuerySchema.parse({
      q: "release",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: section === "messages" ? 8 : 0,
      filesLimit: section === "files" ? 8 : 0,
    });
  }

  function groupWith(...labels: string[]) {
    return {
      id: "group-1",
      participants: ["Ada", ...labels].map((name, index) => ({
        userId: index === 0 ? "caller" : `user-${name}`,
        user: { id: name, email: `${name}@example.com`, name, avatarUpdatedAt: null },
      })),
    };
  }

  it("treats a CSRF token sent as a people cursor as invalid", async () => {
    const result = await service.search("caller", {
      ...globalSearchQuerySchema.parse({
        q: "release",
        roomsLimit: 0,
        messagesLimit: 0,
        filesLimit: 0,
      }),
      peopleCursor: createCsrfToken(config.deriveKey("csrf")),
    });

    expect(result.people).toEqual({ items: [], nextCursor: null });
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it("filters system messages out of the first and later message pages", async () => {
    $queryRaw.mockResolvedValue([]);
    const cursor = encodeSearchCursor(config.deriveKey("search-cursor"), {
      kind: "messages",
      score: 0.5,
      createdAt: "2026-03-01T00:00:00.000Z",
      id: "m-1",
      q: "release",
    });

    await service.search("caller", only("messages"));
    await service.search("caller", { ...only("messages"), messagesCursor: cursor });

    expect($queryRaw).toHaveBeenCalledTimes(2);
    for (const [strings] of $queryRaw.mock.calls) {
      expect(strings.join("?")).toContain(`WHERE m.kind = 'USER'::"MessageKind"`);
    }
  });

  it("names an unnamed group for the caller in message results", async () => {
    $queryRaw.mockResolvedValue([
      {
        id: "m-1",
        roomId: "group-1",
        parentId: null,
        title: "",
        body: "release notes",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
        score: 0.9,
        roomName: null,
        roomKind: "GROUP",
        authorId: "user-Bora",
        authorEmail: "bora@example.com",
        authorName: "Bora",
        authorAvatarUpdatedAt: null,
      },
    ]);
    roomFindMany.mockResolvedValue([groupWith("Bora", "Cem")]);

    const result = await service.search("caller", only("messages"));

    expect(result.messages.items[0]?.room).toEqual({
      id: "group-1",
      name: "Bora, Cem",
      kind: "GROUP",
    });
    expect(roomFindMany).toHaveBeenCalledTimes(1);
  });

  it("names an unnamed group in file results and skips the lookup for named rooms", async () => {
    const hit = {
      id: "file-1",
      originalName: "release.pdf",
      messageId: "m-1",
      body: "",
      title: "",
      parentId: null,
      parentTitle: null,
      roomId: "group-1",
      roomKind: "GROUP",
      score: 0.9,
    };
    $queryRaw.mockResolvedValueOnce([{ ...hit, roomName: null }]);
    roomFindMany.mockResolvedValue([groupWith("Bora")]);

    const unnamed = await service.search("caller", only("files"));
    expect(unnamed.files.items[0]?.room.name).toBe("Bora");

    roomFindMany.mockClear();
    $queryRaw.mockResolvedValueOnce([{ ...hit, roomName: "Sprint" }]);

    const named = await service.search("caller", only("files"));
    expect(named.files.items[0]?.room.name).toBe("Sprint");
    expect(roomFindMany).not.toHaveBeenCalled();
  });

  it("validates query bounds and response shape", () => {
    expect(globalSearchQuerySchema.safeParse({ q: "ab" }).success).toBe(true);
    expect(globalSearchQuerySchema.parse({ q: "  ada  " }).q).toBe("ada");
    expect(globalSearchQuerySchema.safeParse({ peopleLimit: -1 }).success).toBe(false);
    expect(globalSearchQuerySchema.parse({ peopleLimit: 0 }).peopleLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({ roomsLimit: 0 }).roomsLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({ filesLimit: 0 }).filesLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({ filesLimit: "0" }).filesLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({}).roomsLimit).toBe(8);
    expect(globalSearchQuerySchema.parse({}).filesLimit).toBe(8);
    expect(globalSearchQuerySchema.parse({ filesCursor: "abc" }).filesCursor).toBe("abc");
    expect(globalSearchQuerySchema.safeParse({ filesLimit: 21 }).success).toBe(false);
    expect(
      searchPersonItemSchema.safeParse({
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        privateRoomId: "room-1",
      }).success,
    ).toBe(true);
    expect(
      searchRoomItemSchema.safeParse({
        id: "room-1",
        name: "general",
        kind: "CHAT",
        archivedAt: null,
        plugin: null,
      }).success,
    ).toBe(true);
    const fileHit = {
      id: "file-1",
      originalName: "notes.pdf",
      messageId: "msg-1",
      preview: "hello",
      room: { id: "room-1", name: "general", kind: "CHAT" as const },
    };
    expect(
      globalSearchResponseSchema.safeParse({
        people: { items: [], nextCursor: null },
        rooms: { items: [], nextCursor: null },
        messages: { items: [], nextCursor: null },
        files: { items: [fileHit], nextCursor: null },
      }).success,
    ).toBe(true);
    expect(
      globalSearchResponseSchema.safeParse({
        people: { items: [], nextCursor: null },
        rooms: { items: [], nextCursor: null },
        messages: { items: [], nextCursor: null },
      }).success,
    ).toBe(false);
    expect(
      globalSearchResponseSchema.safeParse({
        people: { items: [], nextCursor: null },
        messages: { items: [], nextCursor: null },
      }).success,
    ).toBe(false);
  });

  it("returns empty groups for short queries without querying", async () => {
    const result = await service.search("caller", {
      q: "ab",
      peopleLimit: 8,
      roomsLimit: 8,
      messagesLimit: 8,
      filesLimit: 8,
    });
    expect(result).toEqual({
      people: { items: [], nextCursor: null },
      rooms: { items: [], nextCursor: null },
      messages: { items: [], nextCursor: null },
      files: { items: [], nextCursor: null },
    });
    expect($queryRaw).not.toHaveBeenCalled();
    expect(findMany).not.toHaveBeenCalled();
    expect("ab".length).toBeLessThan(SEARCH_MIN_QUERY_LENGTH);
  });

  it("skips a group when its limit is zero", async () => {
    $queryRaw.mockResolvedValueOnce([
      {
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        score: 0.8,
      },
    ]);

    const result = await service.search("caller", {
      q: "ada",
      peopleLimit: 8,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
    });

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect(result.rooms).toEqual({ items: [], nextCursor: null });
    expect(result.messages).toEqual({ items: [], nextCursor: null });
    expect(result.files).toEqual({ items: [], nextCursor: null });
    expect(result.people.items).toEqual([
      {
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        privateRoomId: null,
      },
    ]);
  });

  it("attaches existing and preferred private room ids without writes", async () => {
    $queryRaw.mockResolvedValueOnce([
      {
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        score: 0.8,
      },
      {
        id: "u-2",
        email: "bob@example.com",
        name: "Bob",
        avatarUpdatedAt: null,
        score: 0.7,
      },
    ]);
    findMany.mockResolvedValueOnce([
      {
        room: {
          id: "priv-old",
          updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          participants: [{ userId: "caller" }, { userId: "u-1" }],
        },
      },
      {
        room: {
          id: "priv-new",
          updatedAt: new Date("2026-02-01T00:00:00.000Z"),
          participants: [{ userId: "caller" }, { userId: "u-1" }],
        },
      },
    ]);

    const result = await service.search("caller", {
      q: "ada",
      peopleLimit: 8,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
    });

    expect(result.people.items).toEqual([
      {
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        privateRoomId: "priv-new",
      },
      {
        id: "u-2",
        email: "bob@example.com",
        name: "Bob",
        avatarUpdatedAt: null,
        privateRoomId: null,
      },
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it("shows mention names in a message preview instead of user ids", async () => {
    $queryRaw.mockResolvedValueOnce([
      {
        id: "m-1",
        roomId: "room-1",
        parentId: null,
        title: null,
        body: "ping <mention:u-9> **now**",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
        score: 0.7,
        roomName: "general",
        roomKind: "CHAT",
        authorId: "u-2",
        authorEmail: "bob@example.com",
        authorName: "Bob",
        authorAvatarUpdatedAt: null,
      },
    ]);
    mentionFindMany.mockResolvedValue([
      { messageId: "m-1", user: { id: "u-9", email: "ada@example.com", name: "Ada" } },
    ]);

    const result = await service.search("caller", {
      q: "ping",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 8,
      filesLimit: 0,
    });

    expect(result.messages.items[0]?.bodyPreview).toBe("ping @Ada now");
    expect(mentionFindMany).toHaveBeenCalledTimes(1);
  });

  it("shows a plugin card in a message preview as its kind", async () => {
    $queryRaw.mockResolvedValueOnce([
      {
        id: "m-1",
        roomId: "room-1",
        parentId: null,
        title: null,
        body: "Lunch? <plugin:cm3x> and <plugin:gone>",
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
        score: 0.7,
        roomName: "general",
        roomKind: "CHAT",
        authorId: "u-2",
        authorEmail: "bob@example.com",
        authorName: "Bob",
        authorAvatarUpdatedAt: null,
      },
    ]);
    embedFindMany.mockResolvedValue([
      { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81", roomId: "room-1" },
    ]);

    const result = await service.search("caller", {
      q: "lunch",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 8,
      filesLimit: 0,
    });

    expect(result.messages.items[0]?.bodyPreview).toBe("Lunch? [poll] and [plugin]");
    expect(embedFindMany).toHaveBeenCalledTimes(1);
  });

  it("maps room and message rows and excludes a bad cursor page", async () => {
    const createdAt = new Date("2026-03-01T00:00:00.000Z");
    $queryRaw
      .mockResolvedValueOnce([
        {
          id: "room-1",
          name: "general",
          kind: "CHAT",
          archivedAt: new Date("2026-02-01T00:00:00.000Z"),
          score: 0.9,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "m-1",
          roomId: "room-1",
          parentId: null,
          title: null,
          body: "hello world\nmore",
          createdAt,
          score: 0.7,
          roomName: "general",
          roomKind: "CHAT",
          authorId: "u-2",
          authorEmail: "bob@example.com",
          authorName: "Bob",
          authorAvatarUpdatedAt: null,
        },
      ]);

    const ok = await service.search("caller", {
      q: "hello",
      peopleLimit: 0,
      roomsLimit: 8,
      messagesLimit: 8,
      filesLimit: 0,
    });
    expect(ok.rooms.items).toEqual([
      {
        id: "room-1",
        name: "general",
        kind: "CHAT",
        archivedAt: "2026-02-01T00:00:00.000Z",
        plugin: null,
      },
    ]);
    expect(ok.messages.items[0]?.bodyPreview).toBe("hello world");
    expect(ok.messages.items[0]?.room).toEqual({
      id: "room-1",
      name: "general",
      kind: "CHAT",
    });

    const bad = await service.search("caller", {
      q: "hello",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 8,
      filesLimit: 0,
      messagesCursor: "not-a-cursor",
    });
    expect(bad.messages).toEqual({ items: [], nextCursor: null });
    expect($queryRaw).toHaveBeenCalledTimes(2);
  });

  function roomsOnly(extra: { roomsCursor?: string } = {}) {
    return globalSearchQuerySchema.parse({
      q: "road",
      peopleLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
      ...extra,
    });
  }

  it("returns a matching plugin room with its plugin identity", async () => {
    $queryRaw.mockResolvedValue([
      {
        id: "room-board",
        name: "Roadmap",
        kind: "PLUGIN",
        archivedAt: null,
        pluginId: "board-plugin",
        pluginRoomType: "board",
        score: 0.6,
      },
    ]);

    const result = await service.search("caller", roomsOnly());

    expect(result.rooms.items).toEqual([
      {
        id: "room-board",
        name: "Roadmap",
        kind: "PLUGIN",
        archivedAt: null,
        plugin: { id: "board-plugin", type: "board" },
      },
    ]);
  });

  it("excludes rooms of a disabled or uninstalled plugin on every room page", async () => {
    $queryRaw.mockResolvedValue([]);
    const roomsCursor = encodeSearchCursor(config.deriveKey("search-cursor"), {
      kind: "rooms",
      score: 0.5,
      id: "room-1",
      q: "road",
    });

    await service.search("caller", roomsOnly());
    await service.search("caller", roomsOnly({ roomsCursor }));

    expect($queryRaw).toHaveBeenCalledTimes(2);
    for (const [strings] of $queryRaw.mock.calls) {
      const sql = strings.join("?").replace(/\s+/g, " ");
      expect(sql).toContain(
        `r.kind <> 'PLUGIN'::"RoomKind" OR EXISTS ( SELECT 1 FROM "plugin_installs" pi WHERE pi."pluginId" = r."pluginId" AND pi.enabled )`,
      );
    }
  });

  it("emits people and rooms nextCursor when there is another page", async () => {
    $queryRaw
      .mockResolvedValueOnce([
        {
          id: "u-1",
          email: "a@example.com",
          name: "Ada",
          avatarUpdatedAt: null,
          score: 0.9,
        },
        {
          id: "u-2",
          email: "b@example.com",
          name: "Adam",
          avatarUpdatedAt: null,
          score: 0.8,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "room-1",
          name: "Ada chat",
          kind: "GROUP",
          archivedAt: null,
          score: 0.95,
        },
        {
          id: "room-2",
          name: "Ada archive",
          kind: "ANNOUNCEMENT",
          archivedAt: null,
          score: 0.8,
        },
      ]);

    const result = await service.search("caller", {
      q: "ada",
      peopleLimit: 1,
      roomsLimit: 1,
      messagesLimit: 0,
      filesLimit: 0,
    });

    expect(result.people.items).toHaveLength(1);
    expect(result.people.nextCursor).toEqual(
      encodeSearchCursor(config.deriveKey("search-cursor"), {
        kind: "people",
        score: 0.9,
        id: "u-1",
        q: "ada",
      }),
    );
    expect(result.rooms.items).toHaveLength(1);
    expect(result.rooms.nextCursor).toEqual(
      encodeSearchCursor(config.deriveKey("search-cursor"), {
        kind: "rooms",
        score: 0.95,
        id: "room-1",
        q: "ada",
      }),
    );
  });

  it("returns a readable attachment whose name matches", async () => {
    $queryRaw.mockResolvedValueOnce([
      fileRow({
        id: "file-1",
        originalName: "roadmap.pdf",
        messageId: "msg-1",
        roomKind: "CHAT",
        body: "see the roadmap",
      }),
    ]);

    const result = await service.search("caller", {
      q: "roadmap",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
    });

    const sql = sqlText($queryRaw.mock.calls[0]);
    const values = callValues($queryRaw.mock.calls[0]);
    expect(sql).toContain('similarity(f."originalName"');
    expect(sql).not.toContain("roadmap");
    expect(values).toContain("roadmap");
    expect(values).toContain("caller");
    expect(result.files.items).toEqual([
      {
        id: "file-1",
        originalName: "roadmap.pdf",
        messageId: "msg-1",
        preview: "see the roadmap",
        room: { id: "room-1", name: "general", kind: "CHAT" },
      },
    ]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("excludes unattached files by inner-joining attachments", async () => {
    $queryRaw.mockResolvedValueOnce([]);
    await service.search("caller", {
      q: "orphan",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
    });
    const sql = sqlText($queryRaw.mock.calls[0]);
    expect(sql).toContain('INNER JOIN "message_attachments" ma ON ma."fileId" = f.id');
    expect(sql).not.toContain('LEFT JOIN "message_attachments"');
    expect(sql).not.toContain('"storageKey"');
  });

  it("excludes files in rooms the caller cannot read", async () => {
    $queryRaw.mockResolvedValueOnce([]);
    await service.search("caller", {
      q: "secret",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
    });
    const sql = sqlText($queryRaw.mock.calls[0]);
    expect(sql).toContain(`r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind")`);
    expect(sql).toContain(`r.kind IN ('PRIVATE'::"RoomKind", 'GROUP'::"RoomKind")`);
    expect(sql).toContain('INNER JOIN "memberships" mem');
    expect(sql).toContain('FROM "room_participants" rp');
    expect(sql).toContain('mem."userId"');
    expect(sql).toContain('rp."userId"');
    expect(callValues($queryRaw.mock.calls[0])).toContain("caller");
  });

  it("keeps archived and hidden readable rooms by not filtering those columns", async () => {
    $queryRaw.mockResolvedValueOnce([]);
    await service.search("caller", {
      q: "archive",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
    });
    const sql = sqlText($queryRaw.mock.calls[0]);
    expect(sql).not.toContain("archivedAt");
    expect(sql).not.toContain("hiddenAt");
    expect(sql).toContain('INNER JOIN "memberships" mem');
    expect(sql).toContain('FROM "room_participants" rp');
  });

  it("maps announcement, chat, quote, and empty previews without storage fields", async () => {
    const longLine = "b".repeat(90);
    $queryRaw.mockResolvedValueOnce([
      fileRow({
        id: "file-root",
        originalName: "root.pdf",
        messageId: "msg-root",
        roomKind: "ANNOUNCEMENT",
        title: "Launch plan",
        parentId: null,
        parentTitle: null,
        body: "not the preview",
      }),
      fileRow({
        id: "file-reply",
        originalName: "reply.pdf",
        messageId: "msg-reply",
        roomKind: "ANNOUNCEMENT",
        title: null,
        parentId: "msg-root",
        parentTitle: "Launch plan",
        body: "reply body",
      }),
      fileRow({
        id: "file-chat",
        originalName: "chat.pdf",
        messageId: "msg-chat",
        roomKind: "CHAT",
        body: `${longLine}\nmore`,
      }),
      fileRow({
        id: "file-private",
        originalName: "private.pdf",
        messageId: "msg-private",
        roomKind: "PRIVATE",
        parentId: "quoted-parent",
        parentTitle: "not a title",
        body: "see the quote",
      }),
      fileRow({
        id: "file-group",
        originalName: "group.pdf",
        messageId: "msg-group",
        roomKind: "GROUP",
        parentId: "quoted-group",
        parentTitle: "also not a title",
        body: "group note",
      }),
      fileRow({
        id: "file-empty",
        originalName: "empty.pdf",
        messageId: "msg-empty",
        roomKind: "CHAT",
        body: "  \n  ",
      }),
    ]);

    const result = await service.search("caller", {
      q: "preview",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
    });
    const items = result.files.items;
    expect(items.map((item) => [item.messageId, item.preview])).toEqual([
      ["msg-root", "Launch plan"],
      ["msg-reply", "Launch plan"],
      ["msg-chat", `${"b".repeat(80)}…`],
      ["msg-private", "see the quote"],
      ["msg-group", "group note"],
      ["msg-empty", ""],
    ]);
    for (const item of items) {
      expect(item).not.toHaveProperty("storageKey");
      expect(item).not.toHaveProperty("uploadedById");
    }
  });

  it("returns an empty files page when the files limit is zero", async () => {
    const result = await service.search("caller", {
      q: "notes",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 0,
    });
    expect(result).toEqual({
      people: { items: [], nextCursor: null },
      rooms: { items: [], nextCursor: null },
      messages: { items: [], nextCursor: null },
      files: { items: [], nextCursor: null },
    });
    expect($queryRaw).not.toHaveBeenCalled();
  });

  it("pages files with a files cursor and leaves the other groups empty", async () => {
    $queryRaw.mockResolvedValueOnce([
      fileRow({ id: "file-a", originalName: "a.pdf", score: 0.9 }),
      fileRow({ id: "file-b", originalName: "b.pdf", score: 0.8 }),
      fileRow({ id: "file-c", originalName: "c.pdf", score: 0.7 }),
    ]);

    const first = await service.search("caller", {
      q: "notes",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 2,
    });
    expect(first.people.items).toEqual([]);
    expect(first.rooms.items).toEqual([]);
    expect(first.messages.items).toEqual([]);
    expect(first.files.items.map((item) => item.id)).toEqual(["file-a", "file-b"]);
    expect(first.files.nextCursor).toEqual(
      encodeSearchCursor(config.deriveKey("search-cursor"), {
        kind: "files",
        score: 0.8,
        id: "file-b",
        q: "notes",
      }),
    );
    expect(sqlText($queryRaw.mock.calls[0])).not.toContain("f.id >");

    $queryRaw.mockResolvedValueOnce([fileRow({ id: "file-c", originalName: "c.pdf", score: 0.7 })]);
    const more = await service.search("caller", {
      q: "notes",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
      filesCursor: first.files.nextCursor ?? undefined,
    });
    expect(more.people).toEqual({ items: [], nextCursor: null });
    expect(more.rooms).toEqual({ items: [], nextCursor: null });
    expect(more.messages).toEqual({ items: [], nextCursor: null });
    expect(more.files.items.map((item) => item.id)).toEqual(["file-c"]);
    expect(sqlText($queryRaw.mock.calls[1])).toContain("f.id >");
    expect(callValues($queryRaw.mock.calls[1])).toContain("file-b");

    const bad = await service.search("caller", {
      q: "notes",
      peopleLimit: 0,
      roomsLimit: 0,
      messagesLimit: 0,
      filesLimit: 8,
      filesCursor: "not-a-cursor",
    });
    expect(bad.files).toEqual({ items: [], nextCursor: null });
    expect($queryRaw).toHaveBeenCalledTimes(2);
  });
});

function sqlText(call: QueryCall | undefined): string {
  return call ? [...call[0]].join(" ") : "";
}

function callValues(call: QueryCall | undefined): unknown[] {
  return call ? call.slice(1) : [];
}

function fileRow(
  overrides: Partial<{
    id: string;
    originalName: string;
    messageId: string;
    body: string;
    title: string | null;
    parentId: string | null;
    parentTitle: string | null;
    roomId: string;
    roomName: string;
    roomKind: "ANNOUNCEMENT" | "CHAT" | "PRIVATE" | "GROUP";
    score: number;
  }> & { id: string; originalName: string },
) {
  return {
    messageId: "msg-1",
    body: "hello",
    title: null,
    parentId: null,
    parentTitle: null,
    roomId: "room-1",
    roomName: "general",
    roomKind: "CHAT" as const,
    score: 0.8,
    ...overrides,
  };
}
