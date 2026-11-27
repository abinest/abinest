import { z } from "zod";

import { messageCallSchema } from "../calls/calls.schema";
import { fileSchema } from "../files/file.schema";
import { createCursorPageSchema, createCursorQuerySchema } from "../pagination/pagination.schema";
import { PLUGIN_ID_PATTERN } from "../plugins/manifest.schema";
import { messageAuthorSchema } from "../rooms/room.schema";

import { messageMentionViewSchema } from "./mention.schema";

export const messageKindSchema = z.enum(["USER", "SYSTEM"]);

export type MessageKind = z.infer<typeof messageKindSchema>;

export const messageSystemEventSchema = z.enum([
  "GROUP_CREATED",
  "PARTICIPANT_ADDED",
  "PARTICIPANT_REMOVED",
  "PARTICIPANT_LEFT",
  "GROUP_RENAMED",
  "CALL",
]);

export type MessageSystemEvent = z.infer<typeof messageSystemEventSchema>;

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

export const EMBED_DATA_MAX_BYTES = 4096;
export const EMBED_KIND_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
export const EMBED_REF_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const utf8 = new TextEncoder();

/** Live card data a plugin publishes to a room; the host never stores it. */
export const embedDataSchema = z
  .record(z.string(), z.json())
  .refine((data) => utf8.encode(JSON.stringify(data)).length <= EMBED_DATA_MAX_BYTES, {
    message: `data must encode to at most ${EMBED_DATA_MAX_BYTES} bytes`,
  });

export type EmbedData = z.infer<typeof embedDataSchema>;

/** A plugin card referenced by a `<plugin:id>` token in a message body. */
export const messageEmbedSchema = z.object({
  id: z.string(),
  pluginId: z.string().regex(PLUGIN_ID_PATTERN),
  kind: z.string().regex(EMBED_KIND_PATTERN),
  ref: z.string().regex(EMBED_REF_PATTERN),
});

export type MessageEmbed = z.infer<typeof messageEmbedSchema>;

export const messageSchema = z.object({
  id: z.string(),
  roomId: z.string(),
  parentId: z.string().nullable(),
  title: z.string().nullable(),
  body: z.string(),
  sequence: z.number().int().positive(),
  lastActivityAt: z.string().datetime(),
  kind: messageKindSchema,
  systemEvent: messageSystemEventSchema.nullable(),
  author: messageAuthorSchema,
  subject: messageAuthorSchema.nullable(),
  call: messageCallSchema.nullable(),
  mentions: z.array(messageMentionViewSchema),
  replyTo: messageReplyToSchema.nullable(),
  attachments: z.array(fileSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  editedAt: z.string().datetime().nullable(),
  embeds: z.array(messageEmbedSchema),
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
