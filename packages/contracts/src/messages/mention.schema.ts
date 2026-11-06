import { z } from "zod";

/**
 * Stable mention tokens stored in message bodies and shared parse helpers.
 * User form: `@<user:<id>>`. Global V1 token: literal `@everyone`.
 * Display labels are not stored in the body; API fills them on read.
 */

export const messageMentionKindSchema = z.enum(["USER", "EVERYONE"]);

export type MessageMentionKind = z.infer<typeof messageMentionKindSchema>;

export const MessageMentionKind = messageMentionKindSchema.enum;

const USER_MENTION_RE = /@<user:([^>\s]+)>/g;
const EVERYONE_MENTION_RE = /@everyone\b/g;

export interface ParsedUserMention {
  kind: "USER";
  userId: string;
}

export interface ParsedEveryoneMention {
  kind: "EVERYONE";
}

export type ParsedMention = ParsedUserMention | ParsedEveryoneMention;

/** Unique mention index facts derived from a markdown body. */
export interface ParsedMessageMentions {
  /** Distinct user ids in appearance order. */
  userIds: string[];
  hasEveryone: boolean;
}

/** Serialize a user mention atom for the stored markdown body. */
export function serializeUserMention(userId: string): string {
  if (userId.trim().length === 0) {
    throw new Error("Mention userId must be non-empty");
  }
  return `@<user:${userId}>`;
}

export const EVERYONE_MENTION_TOKEN = "@everyone";

/** Collect distinct USER ids and whether `@everyone` appears. */
export function parseMessageMentions(body: string): ParsedMessageMentions {
  const userIds: string[] = [];
  const seen = new Set<string>();

  USER_MENTION_RE.lastIndex = 0;
  for (const match of body.matchAll(USER_MENTION_RE)) {
    const userId = match[1]?.trim() ?? "";
    if (userId.length === 0) {
      continue;
    }
    if (seen.has(userId)) {
      continue;
    }
    seen.add(userId);
    userIds.push(userId);
  }

  EVERYONE_MENTION_RE.lastIndex = 0;
  const hasEveryone = EVERYONE_MENTION_RE.test(body);

  return { userIds, hasEveryone };
}

/** Every mention occurrence (duplicates kept) for rich rendering. */
export function findMentionMatches(
  body: string,
): { index: number; length: number; mention: ParsedMention }[] {
  const matches: { index: number; length: number; mention: ParsedMention }[] = [];

  USER_MENTION_RE.lastIndex = 0;
  for (const match of body.matchAll(USER_MENTION_RE)) {
    const userId = match[1]?.trim() ?? "";
    if (userId.length === 0) {
      continue;
    }
    matches.push({
      index: match.index,
      length: match[0].length,
      mention: { kind: "USER", userId },
    });
  }

  EVERYONE_MENTION_RE.lastIndex = 0;
  for (const match of body.matchAll(EVERYONE_MENTION_RE)) {
    matches.push({
      index: match.index,
      length: match[0].length,
      mention: { kind: "EVERYONE" },
    });
  }

  matches.sort((a, b) => a.index - b.index);
  return matches;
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
