import { z } from "zod";
/**
 * Mention facts derived from the stable inline tokens in a message body.
 * User form: `<mention:<id>>`. Global V1 token: `<mention:everyone>`.
 * Display labels are not stored in the body; API fills them on read.
 */
export declare const messageMentionKindSchema: z.ZodEnum<{
    USER: "USER";
    EVERYONE: "EVERYONE";
}>;
export type MessageMentionKind = z.infer<typeof messageMentionKindSchema>;
export declare const MessageMentionKind: {
    USER: "USER";
    EVERYONE: "EVERYONE";
};
/** Unique mention index facts derived from a markdown body. */
export interface ParsedMessageMentions {
    /** Distinct user ids in appearance order. */
    userIds: string[];
    hasEveryone: boolean;
}
/** Collect distinct USER ids and whether `<mention:everyone>` appears (code is ignored). */
export declare function parseMessageMentions(body: string): ParsedMessageMentions;
/** Resolved USER mention for message list/create responses. */
export declare const messageMentionViewSchema: z.ZodObject<{
    userId: z.ZodString;
    label: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
}, z.core.$strict>;
export type MessageMentionView = z.infer<typeof messageMentionViewSchema>;
export declare const mentionCandidatesQuerySchema: z.ZodObject<{
    q: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type MentionCandidatesQuery = z.infer<typeof mentionCandidatesQuerySchema>;
export declare const mentionCandidatesSchema: z.ZodObject<{
    everyone: z.ZodLiteral<true>;
    users: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type MentionCandidates = z.infer<typeof mentionCandidatesSchema>;
export declare const messageMentionedNotificationDataSchema: z.ZodObject<{
    messageId: z.ZodString;
    roomId: z.ZodString;
    mentionKind: z.ZodEnum<{
        USER: "USER";
        EVERYONE: "EVERYONE";
    }>;
}, z.core.$strip>;
export type MessageMentionedNotificationData = z.infer<typeof messageMentionedNotificationDataSchema>;
export declare const MESSAGE_MENTIONED_NOTIFICATION_TYPE: "message.mentioned";
export declare const commandCandidatesQuerySchema: z.ZodObject<{
    q: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type CommandCandidatesQuery = z.infer<typeof commandCandidatesQuerySchema>;
export declare const commandCandidatesSchema: z.ZodObject<{
    commands: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type CommandCandidates = z.infer<typeof commandCandidatesSchema>;
