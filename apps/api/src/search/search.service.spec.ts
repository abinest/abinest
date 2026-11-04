import {
  SEARCH_MIN_QUERY_LENGTH,
  globalSearchQuerySchema,
  globalSearchResponseSchema,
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
  const prisma = { $queryRaw } as unknown as PrismaService;
  const config = { jwtAccessSecret: "unit-test-secret" } as unknown as AppConfigService;
  const service = new SearchService(prisma, config);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("validates query bounds and response shape", () => {
    expect(globalSearchQuerySchema.safeParse({ q: "ab" }).success).toBe(true);
    expect(globalSearchQuerySchema.parse({ q: "  ada  " }).q).toBe("ada");
    expect(globalSearchQuerySchema.safeParse({ peopleLimit: -1 }).success).toBe(false);
    expect(globalSearchQuerySchema.parse({ peopleLimit: 0 }).peopleLimit).toBe(0);
    expect(
      globalSearchResponseSchema.safeParse({
        people: { items: [], nextCursor: null },
        messages: { items: [], nextCursor: null },
      }).success,
    ).toBe(true);
  });

  it("returns empty groups for short queries without querying", async () => {
    const result = await service.search("caller", {
      q: "ab",
      peopleLimit: 8,
      messagesLimit: 8,
    });
    expect(result).toEqual({
      people: { items: [], nextCursor: null },
      messages: { items: [], nextCursor: null },
    });
    expect($queryRaw).not.toHaveBeenCalled();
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
      messagesLimit: 0,
    });

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect(result.messages).toEqual({ items: [], nextCursor: null });
    expect(result.people.items).toEqual([
      {
        id: "u-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
      },
    ]);
  });

  it("maps people and message rows and excludes a bad cursor page", async () => {
    const createdAt = new Date("2026-03-01T00:00:00.000Z");
    $queryRaw.mockResolvedValueOnce([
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
      messagesLimit: 8,
    });
    expect(ok.messages.items[0]?.bodyPreview).toBe("hello world");
    expect(ok.messages.items[0]?.room).toEqual({
      id: "room-1",
      name: "general",
      kind: "CHAT",
    });

    const bad = await service.search("caller", {
      q: "hello",
      peopleLimit: 0,
      messagesLimit: 8,
      messagesCursor: "not-a-cursor",
    });
    expect(bad.messages).toEqual({ items: [], nextCursor: null });
    expect($queryRaw).toHaveBeenCalledTimes(1);
  });

  it("emits a people nextCursor when there is another page", async () => {
    $queryRaw.mockResolvedValueOnce([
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
    ]);

    const result = await service.search("caller", {
      q: "ada",
      peopleLimit: 1,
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
  });
});
