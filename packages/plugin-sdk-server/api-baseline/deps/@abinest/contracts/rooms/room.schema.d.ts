import { z } from "zod";
export declare const roomKindSchema: z.ZodEnum<{
    ANNOUNCEMENT: "ANNOUNCEMENT";
    CHAT: "CHAT";
    PRIVATE: "PRIVATE";
    GROUP: "GROUP";
    PLUGIN: "PLUGIN";
}>;
export type RoomKind = z.infer<typeof roomKindSchema>;
export declare const workspaceRoomKindSchema: z.ZodEnum<{
    ANNOUNCEMENT: "ANNOUNCEMENT";
    CHAT: "CHAT";
    PLUGIN: "PLUGIN";
}>;
export type WorkspaceRoomKind = z.infer<typeof workspaceRoomKindSchema>;
export declare const roomPluginSchema: z.ZodObject<{
    id: z.ZodString;
    type: z.ZodString;
}, z.core.$strip>;
export type RoomPlugin = z.infer<typeof roomPluginSchema>;
export declare const messageAuthorSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
}, z.core.$strip>;
export type MessageAuthor = z.infer<typeof messageAuthorSchema>;
export declare const roomParticipantSchema: z.ZodObject<{
    userId: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
}, z.core.$strip>;
export type RoomParticipant = z.infer<typeof roomParticipantSchema>;
export declare const workspaceRoomSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    slug: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
        PLUGIN: "PLUGIN";
    }>;
    plugin: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodString;
    }, z.core.$strip>>;
    position: z.ZodNullable<z.ZodNumber>;
    archivedAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type WorkspaceRoom = z.infer<typeof workspaceRoomSchema>;
export declare const createWorkspaceRoomSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    name: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
    }>;
}, z.core.$strict>, z.ZodObject<{
    name: z.ZodString;
    kind: z.ZodLiteral<"PLUGIN">;
    pluginId: z.ZodString;
    pluginRoomType: z.ZodString;
}, z.core.$strict>], "kind">;
export type CreateWorkspaceRoomInput = z.infer<typeof createWorkspaceRoomSchema>;
export declare const updateWorkspaceRoomSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strict>;
export type UpdateWorkspaceRoomInput = z.infer<typeof updateWorkspaceRoomSchema>;
export declare const reorderWorkspaceRoomsSchema: z.ZodObject<{
    roomIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type ReorderWorkspaceRoomsInput = z.infer<typeof reorderWorkspaceRoomsSchema>;
/** Path params for idempotent `PUT /rooms/private/:userId` (no request body). */
export declare const openPrivateRoomParamsSchema: z.ZodObject<{
    userId: z.ZodString;
}, z.core.$strict>;
export type OpenPrivateRoomParams = z.infer<typeof openPrivateRoomParamsSchema>;
export declare const createGroupRoomSchema: z.ZodObject<{
    name: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>>, z.ZodTransform<string | null, string | null | undefined>>;
    userIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type CreateGroupRoomInput = z.infer<typeof createGroupRoomSchema>;
export type CreateGroupRoomBody = z.input<typeof createGroupRoomSchema>;
export declare const renameGroupRoomSchema: z.ZodObject<{
    name: z.ZodNullable<z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>>;
}, z.core.$strict>;
export type RenameGroupRoomInput = z.infer<typeof renameGroupRoomSchema>;
export declare const addRoomParticipantSchema: z.ZodObject<{
    userId: z.ZodString;
}, z.core.$strict>;
export type AddRoomParticipantInput = z.infer<typeof addRoomParticipantSchema>;
export declare const hideRoomSchema: z.ZodObject<{
    hidden: z.ZodBoolean;
}, z.core.$strict>;
export type HideRoomInput = z.infer<typeof hideRoomSchema>;
export declare const muteRoomSchema: z.ZodObject<{
    muted: z.ZodBoolean;
}, z.core.$strict>;
export type MuteRoomInput = z.infer<typeof muteRoomSchema>;
export declare const markRoomReadSchema: z.ZodObject<{
    throughSequence: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export type MarkRoomReadInput = z.infer<typeof markRoomReadSchema>;
export declare const directoryQuerySchema: z.ZodObject<{
    includeHidden: z.ZodPipe<z.ZodOptional<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>, z.ZodTransform<boolean, "true" | "false" | undefined>>;
}, z.core.$strict>;
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;
export declare const directoryWorkspaceSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    slug: z.ZodString;
    position: z.ZodNumber;
    rooms: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        slug: z.ZodString;
        kind: z.ZodEnum<{
            ANNOUNCEMENT: "ANNOUNCEMENT";
            CHAT: "CHAT";
            PLUGIN: "PLUGIN";
        }>;
        plugin: z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            type: z.ZodString;
        }, z.core.$strip>>;
        position: z.ZodNullable<z.ZodNumber>;
        archivedAt: z.ZodNullable<z.ZodString>;
        unreadCount: z.ZodNumber;
        lastReadSequence: z.ZodNumber;
        mutedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DirectoryWorkspace = z.infer<typeof directoryWorkspaceSchema>;
export declare const directoryProjectSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    slug: z.ZodString;
    membershipRole: z.ZodEnum<{
        ADMIN: "ADMIN";
        MEMBER: "MEMBER";
    }>;
    workspaces: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        slug: z.ZodString;
        position: z.ZodNumber;
        rooms: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            slug: z.ZodString;
            kind: z.ZodEnum<{
                ANNOUNCEMENT: "ANNOUNCEMENT";
                CHAT: "CHAT";
                PLUGIN: "PLUGIN";
            }>;
            plugin: z.ZodNullable<z.ZodObject<{
                id: z.ZodString;
                type: z.ZodString;
            }, z.core.$strip>>;
            position: z.ZodNullable<z.ZodNumber>;
            archivedAt: z.ZodNullable<z.ZodString>;
            unreadCount: z.ZodNumber;
            lastReadSequence: z.ZodNumber;
            mutedAt: z.ZodNullable<z.ZodString>;
            createdAt: z.ZodString;
            updatedAt: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DirectoryProject = z.infer<typeof directoryProjectSchema>;
export declare const directoryPrivateRoomSchema: z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"PRIVATE">;
    hiddenAt: z.ZodNullable<z.ZodString>;
    lastReadAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
    otherUser: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
    participants: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DirectoryPrivateRoom = z.infer<typeof directoryPrivateRoomSchema>;
export declare const directoryGroupRoomSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    customName: z.ZodNullable<z.ZodString>;
    slug: z.ZodString;
    kind: z.ZodLiteral<"GROUP">;
    hiddenAt: z.ZodNullable<z.ZodString>;
    lastReadAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
    participants: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type DirectoryGroupRoom = z.infer<typeof directoryGroupRoomSchema>;
export declare const directoryDirectRoomSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodLiteral<"PRIVATE">;
    hiddenAt: z.ZodNullable<z.ZodString>;
    lastReadAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
    otherUser: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
    participants: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    customName: z.ZodNullable<z.ZodString>;
    slug: z.ZodString;
    kind: z.ZodLiteral<"GROUP">;
    hiddenAt: z.ZodNullable<z.ZodString>;
    lastReadAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
    participants: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
}, z.core.$strip>], "kind">;
export type DirectoryDirectRoom = z.infer<typeof directoryDirectRoomSchema>;
export declare const directorySchema: z.ZodObject<{
    projects: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        slug: z.ZodString;
        membershipRole: z.ZodEnum<{
            ADMIN: "ADMIN";
            MEMBER: "MEMBER";
        }>;
        workspaces: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            slug: z.ZodString;
            position: z.ZodNumber;
            rooms: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                name: z.ZodString;
                slug: z.ZodString;
                kind: z.ZodEnum<{
                    ANNOUNCEMENT: "ANNOUNCEMENT";
                    CHAT: "CHAT";
                    PLUGIN: "PLUGIN";
                }>;
                plugin: z.ZodNullable<z.ZodObject<{
                    id: z.ZodString;
                    type: z.ZodString;
                }, z.core.$strip>>;
                position: z.ZodNullable<z.ZodNumber>;
                archivedAt: z.ZodNullable<z.ZodString>;
                unreadCount: z.ZodNumber;
                lastReadSequence: z.ZodNumber;
                mutedAt: z.ZodNullable<z.ZodString>;
                createdAt: z.ZodString;
                updatedAt: z.ZodString;
            }, z.core.$strip>>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    directRooms: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodLiteral<"PRIVATE">;
        hiddenAt: z.ZodNullable<z.ZodString>;
        lastReadAt: z.ZodNullable<z.ZodString>;
        unreadCount: z.ZodNumber;
        lastReadSequence: z.ZodNumber;
        mutedAt: z.ZodNullable<z.ZodString>;
        leftAt: z.ZodNullable<z.ZodString>;
        otherUser: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>;
        participants: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>>;
    }, z.core.$strip>, z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        customName: z.ZodNullable<z.ZodString>;
        slug: z.ZodString;
        kind: z.ZodLiteral<"GROUP">;
        hiddenAt: z.ZodNullable<z.ZodString>;
        lastReadAt: z.ZodNullable<z.ZodString>;
        unreadCount: z.ZodNumber;
        lastReadSequence: z.ZodNumber;
        mutedAt: z.ZodNullable<z.ZodString>;
        leftAt: z.ZodNullable<z.ZodString>;
        participants: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>>;
    }, z.core.$strip>], "kind">>;
}, z.core.$strip>;
export type Directory = z.infer<typeof directorySchema>;
export declare const roomSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    customName: z.ZodNullable<z.ZodString>;
    slug: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
        PLUGIN: "PLUGIN";
    }>;
    plugin: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodString;
    }, z.core.$strip>>;
    workspaceId: z.ZodNullable<z.ZodString>;
    projectSlug: z.ZodNullable<z.ZodString>;
    archivedAt: z.ZodNullable<z.ZodString>;
    hiddenAt: z.ZodNullable<z.ZodString>;
    lastReadAt: z.ZodNullable<z.ZodString>;
    unreadCount: z.ZodNumber;
    lastReadSequence: z.ZodNumber;
    lastMessageSequence: z.ZodNumber;
    mutedAt: z.ZodNullable<z.ZodString>;
    leftAt: z.ZodNullable<z.ZodString>;
    otherUser: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
    participants: z.ZodArray<z.ZodObject<{
        userId: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type Room = z.infer<typeof roomSchema>;
