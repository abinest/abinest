import {
  SEARCH_MIN_QUERY_LENGTH,
  globalSearchQuerySchema,
  globalSearchResponseSchema,
  searchPersonItemSchema,
  searchRoomItemSchema,
} from "@app/contracts";

import { type AppConfigService } from "../config/app-config.service";
import { type PrismaService } from "../prisma/prisma.service";

import { encodeSearchCursor } from "./search-cursor";
import { SearchService } from "./search.service";

jest.mock("../prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

describe("SearchService", () => {
  const $queryRaw = jest.fn();
  const findMany = jest.fn();
  const prisma = {
    $queryRaw,
    roomParticipant: { findMany },
  } as unknown as PrismaService;
  const config = { jwtAccessSecret: "unit-test-secret" } as unknown as AppConfigService;
  const service = new SearchService(prisma, config);

  beforeEach(() => {
    jest.resetAllMocks();
    findMany.mockResolvedValue([]);
  });

  it("validates query bounds and response shape", () => {
    expect(globalSearchQuerySchema.safeParse({ q: "ab" }).success).toBe(true);
    expect(globalSearchQuerySchema.parse({ q: "  ada  " }).q).toBe("ada");
    expect(globalSearchQuerySchema.safeParse({ peopleLimit: -1 }).success).toBe(false);
    expect(globalSearchQuerySchema.parse({ peopleLimit: 0 }).peopleLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({ roomsLimit: 0 }).roomsLimit).toBe(0);
    expect(globalSearchQuerySchema.parse({}).roomsLimit).toBe(8);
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
      }).success,
    ).toBe(true);
    expect(
      globalSearchResponseSchema.safeParse({
        people: { items: [], nextCursor: null },
        rooms: { items: [], nextCursor: null },
        messages: { items: [], nextCursor: null },
      }).success,
    ).toBe(true);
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
    });
    expect(result).toEqual({
      people: { items: [], nextCursor: null },
      rooms: { items: [], nextCursor: null },
      messages: { items: [], nextCursor: null },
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
    });

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect(result.rooms).toEqual({ items: [], nextCursor: null });
    expect(result.messages).toEqual({ items: [], nextCursor: null });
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
    });
    expect(ok.rooms.items).toEqual([
      {
        id: "room-1",
        name: "general",
        kind: "CHAT",
        archivedAt: "2026-02-01T00:00:00.000Z",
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
      messagesCursor: "not-a-cursor",
    });
    expect(bad.messages).toEqual({ items: [], nextCursor: null });
    expect($queryRaw).toHaveBeenCalledTimes(2);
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
    });

    expect(result.people.items).toHaveLength(1);
    expect(result.people.nextCursor).toEqual(
      encodeSearchCursor(config.jwtAccessSecret, {
        kind: "people",
        score: 0.9,
        id: "u-1",
        q: "ada",
      }),
    );
    expect(result.rooms.items).toHaveLength(1);
    expect(result.rooms.nextCursor).toEqual(
      encodeSearchCursor(config.jwtAccessSecret, {
        kind: "rooms",
        score: 0.95,
        id: "room-1",
        q: "ada",
      }),
    );
  });
});
