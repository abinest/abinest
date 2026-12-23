import { z } from "zod";
export { presenceSelfUpdatedEventSchema, presenceUpdatedEventSchema, type PresenceSelfUpdatedEvent, type PresenceUpdatedEvent, } from "../presence/presence.schema";
export declare const roomSubscribeSchema: z.ZodObject<{
    roomId: z.ZodString;
}, z.core.$strict>;
export type RoomSubscribeInput = z.infer<typeof roomSubscribeSchema>;
export declare const roomUnsubscribeSchema: z.ZodObject<{
    roomId: z.ZodString;
}, z.core.$strict>;
export type RoomUnsubscribeInput = z.infer<typeof roomUnsubscribeSchema>;
export declare const roomSubscribeAckSchema: z.ZodObject<{
    roomId: z.ZodString;
    ok: z.ZodLiteral<true>;
}, z.core.$strict>;
export type RoomSubscribeAck = z.infer<typeof roomSubscribeAckSchema>;
export declare const roomSubscribeErrorSchema: z.ZodObject<{
    roomId: z.ZodString;
    code: z.ZodLiteral<"ROOM_NOT_FOUND">;
}, z.core.$strict>;
export type RoomSubscribeError = z.infer<typeof roomSubscribeErrorSchema>;
export declare const messageCreatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"message.created">;
    roomId: z.ZodString;
    message: z.ZodObject<{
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
    threadId: z.ZodNullable<z.ZodString>;
    threadLastActivityAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type MessageCreatedEvent = z.infer<typeof messageCreatedEventSchema>;
export declare const messageUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"message.updated">;
    roomId: z.ZodString;
    message: z.ZodObject<{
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
}, z.core.$strip>;
export type MessageUpdatedEvent = z.infer<typeof messageUpdatedEventSchema>;
export declare const PLUGIN_EVENT_NAME_MAX_LENGTH = 64;
export declare const PLUGIN_EVENT_NAME_PATTERN: RegExp;
export declare const pluginEventNameSchema: z.ZodString;
export declare const PLUGIN_EVENT_DATA_MAX_BYTES: number;
export declare const pluginEventDataSchema: z.ZodRecord<z.ZodString, z.ZodJSONSchema>;
export type PluginEventData = z.infer<typeof pluginEventDataSchema>;
export declare const PLUGIN_CHANNEL_NAME_PATTERN: RegExp;
export declare const PLUGIN_CHANNEL_KEY_PATTERN: RegExp;
export declare const PLUGIN_CHANNEL_ROOM_ID_PATTERN: RegExp;
export declare const pluginChannelNameSchema: z.ZodString;
export declare const pluginChannelKeySchema: z.ZodString;
export declare const pluginChannelRoomIdSchema: z.ZodString;
export declare const pluginChannelSubscribeSchema: z.ZodObject<{
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodOptional<z.ZodString>;
    key: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type PluginChannelSubscribeInput = z.infer<typeof pluginChannelSubscribeSchema>;
export declare const pluginChannelUnsubscribeSchema: z.ZodObject<{
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodOptional<z.ZodString>;
    key: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type PluginChannelUnsubscribeInput = z.infer<typeof pluginChannelUnsubscribeSchema>;
export declare const pluginChannelRefusalSchema: z.ZodEnum<{
    denied: "denied";
    unavailable: "unavailable";
}>;
export type PluginChannelRefusal = z.infer<typeof pluginChannelRefusalSchema>;
export declare const pluginChannelAckSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    ok: z.ZodLiteral<true>;
}, z.core.$strict>, z.ZodObject<{
    ok: z.ZodLiteral<false>;
    reason: z.ZodEnum<{
        denied: "denied";
        unavailable: "unavailable";
    }>;
}, z.core.$strict>], "ok">;
export type PluginChannelAck = z.infer<typeof pluginChannelAckSchema>;
export declare const pluginChannelEventSchema: z.ZodObject<{
    event: z.ZodString;
    data: z.ZodRecord<z.ZodString, z.ZodJSONSchema>;
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodNullable<z.ZodString>;
    key: z.ZodNullable<z.ZodString>;
    type: z.ZodLiteral<"plugin.channel.event">;
}, z.core.$strip>;
export type PluginChannelEvent = z.infer<typeof pluginChannelEventSchema>;
export declare const pluginChannelEndedReasonSchema: z.ZodEnum<{
    revoked: "revoked";
    unavailable: "unavailable";
    kicked: "kicked";
    closed: "closed";
}>;
export type PluginChannelEndedReason = z.infer<typeof pluginChannelEndedReasonSchema>;
export declare const pluginChannelEndedEventSchema: z.ZodObject<{
    reason: z.ZodEnum<{
        revoked: "revoked";
        unavailable: "unavailable";
        kicked: "kicked";
        closed: "closed";
    }>;
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodNullable<z.ZodString>;
    key: z.ZodNullable<z.ZodString>;
    type: z.ZodLiteral<"plugin.channel.ended">;
}, z.core.$strip>;
export type PluginChannelEndedEvent = z.infer<typeof pluginChannelEndedEventSchema>;
export declare const roomUnreadUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"room.unread.updated">;
    roomId: z.ZodString;
    unreadCount: z.ZodNumber;
    lastMessageSequence: z.ZodNumber;
    mentioned: z.ZodBoolean;
}, z.core.$strip>;
export type RoomUnreadUpdatedEvent = z.infer<typeof roomUnreadUpdatedEventSchema>;
export declare const roomReadUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"room.read.updated">;
    roomId: z.ZodString;
    lastReadSequence: z.ZodNumber;
    unreadCount: z.ZodNumber;
}, z.core.$strip>;
export type RoomReadUpdatedEvent = z.infer<typeof roomReadUpdatedEventSchema>;
export declare const roomMuteUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"room.mute.updated">;
    roomId: z.ZodString;
    mutedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type RoomMuteUpdatedEvent = z.infer<typeof roomMuteUpdatedEventSchema>;
/** Personal signal to refetch the directory after room visibility changes. */
export declare const directoryChangedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"directory.changed">;
    roomId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type DirectoryChangedEvent = z.infer<typeof directoryChangedEventSchema>;
export declare const notificationEventSchema: z.ZodObject<{
    type: z.ZodEnum<{
        "notification.created": "notification.created";
        "notification.read": "notification.read";
    }>;
    notificationType: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
export declare const callUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"call.updated">;
    call: z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        roomKind: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
        }>;
        status: z.ZodEnum<{
            RINGING: "RINGING";
            ACTIVE: "ACTIVE";
            ENDED: "ENDED";
        }>;
        outcome: z.ZodNullable<z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>>;
        callerId: z.ZodString;
        ringExpiresAt: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        participants: z.ZodArray<z.ZodObject<{
            user: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            state: z.ZodEnum<{
                RINGING: "RINGING";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                JOINED: "JOINED";
                LEFT: "LEFT";
            }>;
            joinedAt: z.ZodNullable<z.ZodString>;
            leftAt: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strip>;
export type CallUpdatedEvent = z.infer<typeof callUpdatedEventSchema>;
export declare const realtimeEventSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    type: z.ZodLiteral<"message.created">;
    roomId: z.ZodString;
    message: z.ZodObject<{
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
    threadId: z.ZodNullable<z.ZodString>;
    threadLastActivityAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"message.updated">;
    roomId: z.ZodString;
    message: z.ZodObject<{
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
}, z.core.$strip>, z.ZodObject<{
    event: z.ZodString;
    data: z.ZodRecord<z.ZodString, z.ZodJSONSchema>;
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodNullable<z.ZodString>;
    key: z.ZodNullable<z.ZodString>;
    type: z.ZodLiteral<"plugin.channel.event">;
}, z.core.$strip>, z.ZodObject<{
    reason: z.ZodEnum<{
        revoked: "revoked";
        unavailable: "unavailable";
        kicked: "kicked";
        closed: "closed";
    }>;
    pluginId: z.ZodString;
    channel: z.ZodString;
    roomId: z.ZodNullable<z.ZodString>;
    key: z.ZodNullable<z.ZodString>;
    type: z.ZodLiteral<"plugin.channel.ended">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"room.unread.updated">;
    roomId: z.ZodString;
    unreadCount: z.ZodNumber;
    lastMessageSequence: z.ZodNumber;
    mentioned: z.ZodBoolean;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"room.read.updated">;
    roomId: z.ZodString;
    lastReadSequence: z.ZodNumber;
    unreadCount: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"room.mute.updated">;
    roomId: z.ZodString;
    mutedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"directory.changed">;
    roomId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"presence.updated">;
    userId: z.ZodString;
    status: z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        OFFLINE: "OFFLINE";
    }>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"presence.self.updated">;
    availability: z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        INVISIBLE: "INVISIBLE";
    }>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"call.updated">;
    call: z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        roomKind: z.ZodEnum<{
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
        }>;
        status: z.ZodEnum<{
            RINGING: "RINGING";
            ACTIVE: "ACTIVE";
            ENDED: "ENDED";
        }>;
        outcome: z.ZodNullable<z.ZodEnum<{
            COMPLETED: "COMPLETED";
            MISSED: "MISSED";
            DECLINED: "DECLINED";
            CANCELLED: "CANCELLED";
        }>>;
        callerId: z.ZodString;
        ringExpiresAt: z.ZodString;
        answeredAt: z.ZodNullable<z.ZodString>;
        endedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        participants: z.ZodArray<z.ZodObject<{
            user: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
            state: z.ZodEnum<{
                RINGING: "RINGING";
                MISSED: "MISSED";
                DECLINED: "DECLINED";
                JOINED: "JOINED";
                LEFT: "LEFT";
            }>;
            joinedAt: z.ZodNullable<z.ZodString>;
            leftAt: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodEnum<{
        "notification.created": "notification.created";
        "notification.read": "notification.read";
    }>;
    notificationType: z.ZodOptional<z.ZodString>;
}, z.core.$strip>], "type">;
export type RealtimeEvent = z.infer<typeof realtimeEventSchema>;
