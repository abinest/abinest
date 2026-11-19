import { z } from "zod";

import { EVERYONE_MENTION_ID, extractInlineTokens } from "./inline-token";

/**
 * Mention facts derived from the stable inline tokens in a message body.
 * User form: `<mention:<id>>`. Global V1 token: `<mention:everyone>`.
 * Display labels are not stored in the body; API fills them on read.
 */

export const messageMentionKindSchema = z.enum(["USER", "EVERYONE"]);

export type MessageMentionKind = z.infer<typeof messageMentionKindSchema>;

export const MessageMentionKind = messageMentionKindSchema.enum;

/** Unique mention index facts derived from a markdown body. */
export interface ParsedMessageMentions {
  /** Distinct user ids in appearance order. */
  userIds: string[];
  hasEveryone: boolean;
}

/** Collect distinct USER ids and whether `<mention:everyone>` appears (code is ignored). */
export function parseMessageMentions(body: string): ParsedMessageMentions {
  const userIds: string[] = [];
  const seen = new Set<string>();
  let hasEveryone = false;

  for (const token of extractInlineTokens(body)) {
    if (token.kind !== "mention") {
      continue;
    }
    if (token.id === EVERYONE_MENTION_ID) {
      hasEveryone = true;
      continue;
    }
    if (!seen.has(token.id)) {
      seen.add(token.id);
      userIds.push(token.id);
    }
  }

  return { userIds, hasEveryone };
}

/** Resolved USER mention for message list/create responses. */
export const messageMentionViewSchema = z
  .object({
    userId: z.string().min(1),
    label: z.string().min(1),
    email: z.email(),
    name: z.string().nullable(),
    /** Null when the mentioned user has no avatar; ISO datetime or Date when set. */
    avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
  })
  .strict();

export type MessageMentionView = z.infer<typeof messageMentionViewSchema>;

export const mentionCandidatesQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
  })
  .strict();

export type MentionCandidatesQuery = z.infer<typeof mentionCandidatesQuerySchema>;

export const mentionCandidatesSchema = z
  .object({
    everyone: z.literal(true),
    users: z.array(
      z
        .object({
          id: z.string(),
          email: z.email(),
          name: z.string().nullish(),
          /** Null when the candidate has no avatar; ISO datetime or Date when set. */
          avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export type MentionCandidates = z.infer<typeof mentionCandidatesSchema>;

export const messageMentionedNotificationDataSchema = z.object({
  messageId: z.string().min(1),
  roomId: z.string().min(1),
  mentionKind: messageMentionKindSchema,
});

export type MessageMentionedNotificationData = z.infer<
  typeof messageMentionedNotificationDataSchema
>;

export const MESSAGE_MENTIONED_NOTIFICATION_TYPE = "message.mentioned" as const;

export const commandCandidatesQuerySchema = z
  .object({
    q: z.string().trim().max(64).optional(),
  })
  .strict();

export type CommandCandidatesQuery = z.infer<typeof commandCandidatesQuerySchema>;

export const commandCandidatesSchema = z
  .object({
    commands: z.array(
      z
        .object({
          name: z.string(),
          description: z.string().nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export type CommandCandidates = z.infer<typeof commandCandidatesSchema>;
