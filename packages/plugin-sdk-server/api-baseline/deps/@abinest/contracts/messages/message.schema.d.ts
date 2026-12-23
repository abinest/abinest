import { z } from "zod";
export declare const messageKindSchema: z.ZodEnum<{
    USER: "USER";
    SYSTEM: "SYSTEM";
}>;
export type MessageKind = z.infer<typeof messageKindSchema>;
export declare const messageSystemEventSchema: z.ZodEnum<{
    GROUP_CREATED: "GROUP_CREATED";
    PARTICIPANT_ADDED: "PARTICIPANT_ADDED";
    PARTICIPANT_REMOVED: "PARTICIPANT_REMOVED";
    PARTICIPANT_LEFT: "PARTICIPANT_LEFT";
    GROUP_RENAMED: "GROUP_RENAMED";
    CALL: "CALL";
}>;
export type MessageSystemEvent = z.infer<typeof messageSystemEventSchema>;
export declare const MESSAGE_SORTABLE_FIELDS: readonly ["createdAt", "lastActivityAt"];
export type MessageSortField = (typeof MESSAGE_SORTABLE_FIELDS)[number];
export declare const messageListQuerySchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    sort: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<import("../pagination/pagination.schema").SortItem<"createdAt" | "lastActivityAt">[], string | undefined>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
}, z.core.$strip>;
export type MessageListQuery = z.infer<typeof messageListQuerySchema>;
export declare const messageReplyToSchema: z.ZodObject<{
    id: z.ZodString;
    author: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
    bodyPreview: z.ZodString;
}, z.core.$strip>;
export type MessageReplyTo = z.infer<typeof messageReplyToSchema>;
/** Optional claim list. Duplicate ids fail parse; an empty array means no attachments. */
export declare const messageFileIdsSchema: z.ZodOptional<z.ZodArray<z.ZodString>>;
export declare const EMBED_KIND_PATTERN: RegExp;
export declare const EMBED_REF_PATTERN: RegExp;
/** A plugin card referenced by a `<plugin:id>` token in a message body. */
export declare const messageEmbedSchema: z.ZodObject<{
    id: z.ZodString;
    pluginId: z.ZodString;
    kind: z.ZodString;
    ref: z.ZodString;
}, z.core.$strip>;
export type MessageEmbed = z.infer<typeof messageEmbedSchema>;
export declare const messageSchema: z.ZodObject<{
    id: z.ZodString;
    roomId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    title: z.ZodNullable<z.ZodString>;
    body: z.ZodString;
    sequence: z.ZodNumber;
    lastActivityAt: z.ZodString;
    kind: z.ZodEnum<{
        USER: "USER";
        SYSTEM: "SYSTEM";
    }>;
    systemEvent: z.ZodNullable<z.ZodEnum<{
        GROUP_CREATED: "GROUP_CREATED";
        PARTICIPANT_ADDED: "PARTICIPANT_ADDED";
        PARTICIPANT_REMOVED: "PARTICIPANT_REMOVED";
        PARTICIPANT_LEFT: "PARTICIPANT_LEFT";
        GROUP_RENAMED: "GROUP_RENAMED";
        CALL: "CALL";
    }>>;
    author: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
    subject: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
    call: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        outcome: z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>;
        callerId: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodString;
    }, z.core.$strip>>;
    mentions: z.ZodArray<z.ZodObject<{
        userId: z.ZodString;
        label: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strict>>;
    replyTo: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        author: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>;
        bodyPreview: z.ZodString;
    }, z.core.$strip>>;
    attachments: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        originalName: z.ZodString;
        mimeType: z.ZodString;
        byteSize: z.ZodNumber;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    editedAt: z.ZodNullable<z.ZodString>;
    embeds: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        pluginId: z.ZodString;
        kind: z.ZodString;
        ref: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type Message = z.infer<typeof messageSchema>;
export declare const messageListPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        title: z.ZodNullable<z.ZodString>;
        body: z.ZodString;
        sequence: z.ZodNumber;
        lastActivityAt: z.ZodString;
        kind: z.ZodEnum<{
            USER: "USER";
            SYSTEM: "SYSTEM";
        }>;
        systemEvent: z.ZodNullable<z.ZodEnum<{
            GROUP_CREATED: "GROUP_CREATED";
            PARTICIPANT_ADDED: "PARTICIPANT_ADDED";
            PARTICIPANT_REMOVED: "PARTICIPANT_REMOVED";
            PARTICIPANT_LEFT: "PARTICIPANT_LEFT";
            GROUP_RENAMED: "GROUP_RENAMED";
            CALL: "CALL";
        }>>;
        author: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>;
        subject: z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>>;
        call: z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            outcome: z.ZodEnum<{
                COMPLETED: "COMPLETED";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                CANCELLED: "CANCELLED";
            }>;
            callerId: z.ZodString;
            answeredAt: z.ZodNullable<z.ZodString>;
            endedAt: z.ZodString;
        }, z.core.$strip>>;
        mentions: z.ZodArray<z.ZodObject<{
            userId: z.ZodString;
            label: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strict>>;
        replyTo: z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            author: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            bodyPreview: z.ZodString;
        }, z.core.$strip>>;
        attachments: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            originalName: z.ZodString;
            mimeType: z.ZodString;
            byteSize: z.ZodNumber;
            createdAt: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        editedAt: z.ZodNullable<z.ZodString>;
        embeds: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            pluginId: z.ZodString;
            kind: z.ZodString;
            ref: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type MessageListPage = z.infer<typeof messageListPageSchema>;
export declare const createAnnouncementRootSchema: z.ZodObject<{
    title: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
    fileIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type CreateAnnouncementRootInput = z.infer<typeof createAnnouncementRootSchema>;
export declare const createChatMessageSchema: z.ZodObject<{
    body: z.ZodOptional<z.ZodString>;
    parentId: z.ZodOptional<z.ZodString>;
    fileIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type CreateChatMessageInput = z.infer<typeof createChatMessageSchema>;
export declare const createAnnouncementReplySchema: z.ZodObject<{
    parentId: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
    fileIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type CreateAnnouncementReplyInput = z.infer<typeof createAnnouncementReplySchema>;
export declare const createMessageSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    body: z.ZodOptional<z.ZodString>;
    parentId: z.ZodOptional<z.ZodString>;
    fileIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
/** PATCH body for a chat, private, group, or announcement-reply message (no parentId). */
export declare const updateChatMessageSchema: z.ZodObject<{
    body: z.ZodString;
}, z.core.$strict>;
export type UpdateChatMessageInput = z.infer<typeof updateChatMessageSchema>;
/** PATCH body for an announcement root (title required, body optional, no fileIds). */
export declare const updateAnnouncementRootSchema: z.ZodObject<{
    title: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type UpdateAnnouncementRootInput = z.infer<typeof updateAnnouncementRootSchema>;
/** Loose PATCH envelope; service validates by message kind. */
export declare const updateMessageSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    body: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type UpdateMessageInput = z.infer<typeof updateMessageSchema>;
