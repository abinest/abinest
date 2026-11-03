import { z } from "zod";

import { createCursorPageSchema, createCursorQuerySchema } from "../pagination/pagination.schema";
import { messageAuthorSchema } from "../rooms/room.schema";

import { messageMentionViewSchema } from "./mention.schema";

export const MESSAGE_SORTABLE_FIELDS = ["createdAt", "lastActivityAt"] as const;

export type MessageSortField = (typeof MESSAGE_SORTABLE_FIELDS)[number];

export const messageListQuerySchema = createCursorQuerySchema({
  sortableFields: MESSAGE_SORTABLE_FIELDS,
});

export type MessageListQuery = z.infer<typeof messageListQuerySchema>;

export const messageReplyToSchema = z.object({
  id: z.string(),
  author: messageAuthorSchema,
  bodyPreview: z.string(),
});

export type MessageReplyTo = z.infer<typeof messageReplyToSchema>;

export const messageSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  parentId: z.string().nullable(),
  title: z.string().nullable(),
  body: z.string(),
  sequence: z.number().int().positive(),
  lastActivityAt: z.string().datetime(),
  author: messageAuthorSchema,
  mentions: z.array(messageMentionViewSchema),
  replyTo: messageReplyToSchema.nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  editedAt: z.string().datetime().nullable(),
});

export type Message = z.infer<typeof messageSchema>;

export const messageListPageSchema = createCursorPageSchema(messageSchema);

export type MessageListPage = z.infer<typeof messageListPageSchema>;

export const createAnnouncementRootSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().max(4000).optional(),
  })
  .strict();

export type CreateAnnouncementRootInput = z.infer<typeof createAnnouncementRootSchema>;

export const createChatMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
    parentId: z.string().min(1).optional(),
  })
  .strict();

export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;

export const createAnnouncementReplySchema = z
  .object({
    parentId: z.string().min(1),
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export type CreateAnnouncementReplyInput = z.infer<typeof createAnnouncementReplySchema>;

export const createMessageSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().max(4000).optional(),
    parentId: z.string().min(1).optional(),
  })
  .strict();

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

/** PATCH body for a chat, private, group, or announcement-reply message (no parentId). */
export const updateChatMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(4000),
  })
  .strict();

export type UpdateChatMessageInput = z.infer<typeof updateChatMessageSchema>;

/** PATCH body for an announcement root (title required, body optional). */
export const updateAnnouncementRootSchema = createAnnouncementRootSchema;

export type UpdateAnnouncementRootInput = z.infer<typeof updateAnnouncementRootSchema>;

/** Loose PATCH envelope; service validates by message kind. */
export const updateMessageSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().max(4000).optional(),
  })
  .strict();

export type UpdateMessageInput = z.infer<typeof updateMessageSchema>;
