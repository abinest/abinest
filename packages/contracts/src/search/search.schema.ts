import { z } from "zod";

import { messageAuthorSchema, roomKindSchema, roomPluginSchema } from "../rooms/room.schema";

/** Trimmed query must reach this length before fuzzy search runs. */
export const SEARCH_MIN_QUERY_LENGTH = 3;
/** Default page size per Spotlight group when a limit is omitted. */
export const SEARCH_DEFAULT_GROUP_LIMIT = 8;
/** Hard cap for per-group limits (0 skips that group). */
export const SEARCH_MAX_GROUP_LIMIT = 20;
/** Max characters accepted for `q`. */
export const SEARCH_MAX_QUERY_LENGTH = 120;

const searchGroupLimitSchema = z.coerce
  .number()
  .int()
  .min(0)
  .max(SEARCH_MAX_GROUP_LIMIT)
  .default(SEARCH_DEFAULT_GROUP_LIMIT);

/** Query for authenticated `GET /search`. */
export const globalSearchQuerySchema = z
  .object({
    q: z.string().trim().max(SEARCH_MAX_QUERY_LENGTH).default(""),
    peopleLimit: searchGroupLimitSchema,
    roomsLimit: searchGroupLimitSchema,
    messagesLimit: searchGroupLimitSchema,
    filesLimit: searchGroupLimitSchema,
    peopleCursor: z.string().min(1).optional(),
    roomsCursor: z.string().min(1).optional(),
    messagesCursor: z.string().min(1).optional(),
    filesCursor: z.string().min(1).optional(),
  })
  .strict();

export type GlobalSearchQuery = z.infer<typeof globalSearchQuerySchema>;

/** Person hit — fields needed to open or navigate to a private room. */
export const searchPersonItemSchema = z
  .object({
    id: z.string(),
    email: z.email(),
    name: z.string().nullable(),
    avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
    privateRoomId: z.string().nullable(),
  })
  .strict();

export type SearchPersonItem = z.infer<typeof searchPersonItemSchema>;

/** Named room hit — navigation + archive affordance. */
export const searchRoomItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: roomKindSchema,
  archivedAt: z.string().datetime().nullable(),
  plugin: roomPluginSchema.nullable(),
});

export type SearchRoomItem = z.infer<typeof searchRoomItemSchema>;

/** Room context on a message hit (navigation + group label). */
export const searchMessageRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: roomKindSchema,
});

export type SearchMessageRoom = z.infer<typeof searchMessageRoomSchema>;

/** Message hit — preview + permalink fields. */
export const searchMessageItemSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  parentId: z.string().nullable(),
  title: z.string().nullable(),
  bodyPreview: z.string(),
  createdAt: z.string().datetime(),
  room: searchMessageRoomSchema,
  author: messageAuthorSchema,
});

export type SearchMessageItem = z.infer<typeof searchMessageItemSchema>;

/** Attached-file hit — name, owning message, and room context. */
export const searchFileItemSchema = z.object({
  id: z.string(),
  originalName: z.string(),
  messageId: z.string(),
  preview: z.string(),
  room: searchMessageRoomSchema,
});

export type SearchFileItem = z.infer<typeof searchFileItemSchema>;

export const searchGroupPageSchema = <TItem extends z.ZodTypeAny>(itemSchema: TItem) =>
  z.object({
    items: z.array(itemSchema),
    nextCursor: z.string().nullable(),
  });

export const searchPeoplePageSchema = searchGroupPageSchema(searchPersonItemSchema);
export const searchRoomsPageSchema = searchGroupPageSchema(searchRoomItemSchema);
export const searchMessagesPageSchema = searchGroupPageSchema(searchMessageItemSchema);
export const searchFilesPageSchema = searchGroupPageSchema(searchFileItemSchema);

export type SearchPeoplePage = z.infer<typeof searchPeoplePageSchema>;
export type SearchRoomsPage = z.infer<typeof searchRoomsPageSchema>;
export type SearchMessagesPage = z.infer<typeof searchMessagesPageSchema>;
export type SearchFilesPage = z.infer<typeof searchFilesPageSchema>;

/** Grouped Spotlight response for `GET /search`. */
export const globalSearchResponseSchema = z.object({
  people: searchPeoplePageSchema,
  rooms: searchRoomsPageSchema,
  messages: searchMessagesPageSchema,
  files: searchFilesPageSchema,
});

export type GlobalSearchResponse = z.infer<typeof globalSearchResponseSchema>;
