import { z } from "zod";

import { fileSchema } from "../files/file.schema";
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

/** Optional claim list. Duplicate ids fail parse; an empty array means no attachments. */
export const messageFileIdsSchema = z
  .array(z.string().min(1))
  .optional()
  .superRefine((ids, ctx) => {
    if (!ids) {
      return;
    }
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) {
        ctx.addIssue({
          code: "custom",
          message: "fileIds must be unique",
        });
        return;
      }
      seen.add(id);
    }
  });

function requireBodyOrFiles(
  value: { body?: string; fileIds?: string[] },
  ctx: z.RefinementCtx,
): void {
  const body = value.body?.trim() ?? "";
  const fileCount = value.fileIds?.length ?? 0;
  if (body.length >= 1 || fileCount >= 1) {
    return;
  }
  ctx.addIssue({
    code: "custom",
    message: "A message body or file is required",
    path: ["body"],
  });
}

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
  attachments: z.array(fileSchema),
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
    fileIds: messageFileIdsSchema,
  })
  .strict();

export type CreateAnnouncementRootInput = z.infer<typeof createAnnouncementRootSchema>;

export const createChatMessageSchema = z
  .object({
    body: z.string().trim().max(4000).optional(),
    parentId: z.string().min(1).optional(),
    fileIds: messageFileIdsSchema,
  })
  .strict()
  .superRefine(requireBodyOrFiles);

export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;

export const createAnnouncementReplySchema = z
  .object({
    parentId: z.string().min(1),
    body: z.string().trim().max(4000).optional(),
    fileIds: messageFileIdsSchema,
  })
  .strict()
  .superRefine(requireBodyOrFiles);

export type CreateAnnouncementReplyInput = z.infer<typeof createAnnouncementReplySchema>;

export const createMessageSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().max(4000).optional(),
    parentId: z.string().min(1).optional(),
    fileIds: messageFileIdsSchema,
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

/** PATCH body for an announcement root (title required, body optional, no fileIds). */
export const updateAnnouncementRootSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().max(4000).optional(),
  })
  .strict();

export type UpdateAnnouncementRootInput = z.infer<typeof updateAnnouncementRootSchema>;

/** Loose PATCH envelope; service validates by message kind. */
export const updateMessageSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().max(4000).optional(),
  })
  .strict();

export type UpdateMessageInput = z.infer<typeof updateMessageSchema>;
