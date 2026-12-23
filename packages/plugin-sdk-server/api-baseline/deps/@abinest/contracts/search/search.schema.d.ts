import { z } from "zod";
/** Trimmed query must reach this length before fuzzy search runs. */
export declare const SEARCH_MIN_QUERY_LENGTH = 3;
/** Default page size per Spotlight group when a limit is omitted. */
export declare const SEARCH_DEFAULT_GROUP_LIMIT = 8;
/** Hard cap for per-group limits (0 skips that group). */
export declare const SEARCH_MAX_GROUP_LIMIT = 20;
/** Max characters accepted for `q`. */
export declare const SEARCH_MAX_QUERY_LENGTH = 120;
/** Query for authenticated `GET /search`. */
export declare const globalSearchQuerySchema: z.ZodObject<{
    q: z.ZodDefault<z.ZodString>;
    peopleLimit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    roomsLimit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    messagesLimit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    filesLimit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    peopleCursor: z.ZodOptional<z.ZodString>;
    roomsCursor: z.ZodOptional<z.ZodString>;
    messagesCursor: z.ZodOptional<z.ZodString>;
    filesCursor: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type GlobalSearchQuery = z.infer<typeof globalSearchQuerySchema>;
/** Person hit — fields needed to open or navigate to a private room. */
export declare const searchPersonItemSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    privateRoomId: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type SearchPersonItem = z.infer<typeof searchPersonItemSchema>;
/** Named room hit — navigation + archive affordance. */
export declare const searchRoomItemSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
        PLUGIN: "PLUGIN";
    }>;
    archivedAt: z.ZodNullable<z.ZodString>;
    plugin: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type SearchRoomItem = z.infer<typeof searchRoomItemSchema>;
/** Room context on a message hit (navigation + group label). */
export declare const searchMessageRoomSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
        PLUGIN: "PLUGIN";
    }>;
}, z.core.$strip>;
export type SearchMessageRoom = z.infer<typeof searchMessageRoomSchema>;
/** Message hit — preview + permalink fields. */
export declare const searchMessageItemSchema: z.ZodObject<{
    id: z.ZodString;
    roomId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    title: z.ZodNullable<z.ZodString>;
    bodyPreview: z.ZodString;
    createdAt: z.ZodString;
    room: z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        kind: z.ZodEnum<{
            ANNOUNCEMENT: "ANNOUNCEMENT";
            CHAT: "CHAT";
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
            PLUGIN: "PLUGIN";
        }>;
    }, z.core.$strip>;
    author: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type SearchMessageItem = z.infer<typeof searchMessageItemSchema>;
/** Attached-file hit — name, owning message, and room context. */
export declare const searchFileItemSchema: z.ZodObject<{
    id: z.ZodString;
    originalName: z.ZodString;
    messageId: z.ZodString;
    preview: z.ZodString;
    room: z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        kind: z.ZodEnum<{
            ANNOUNCEMENT: "ANNOUNCEMENT";
            CHAT: "CHAT";
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
            PLUGIN: "PLUGIN";
        }>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type SearchFileItem = z.infer<typeof searchFileItemSchema>;
export declare const searchGroupPageSchema: <TItem extends z.ZodTypeAny>(itemSchema: TItem) => z.ZodObject<{
    items: z.ZodArray<TItem>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const searchPeoplePageSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        privateRoomId: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const searchRoomsPageSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        kind: z.ZodEnum<{
            ANNOUNCEMENT: "ANNOUNCEMENT";
            CHAT: "CHAT";
            PRIVATE: "PRIVATE";
            GROUP: "GROUP";
            PLUGIN: "PLUGIN";
        }>;
        archivedAt: z.ZodNullable<z.ZodString>;
        plugin: z.ZodNullable<z.ZodObject<{
            id: z.ZodString;
            type: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const searchMessagesPageSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        roomId: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        title: z.ZodNullable<z.ZodString>;
        bodyPreview: z.ZodString;
        createdAt: z.ZodString;
        room: z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            kind: z.ZodEnum<{
                ANNOUNCEMENT: "ANNOUNCEMENT";
                CHAT: "CHAT";
                PRIVATE: "PRIVATE";
                GROUP: "GROUP";
                PLUGIN: "PLUGIN";
            }>;
        }, z.core.$strip>;
        author: z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        }, z.core.$strip>;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const searchFilesPageSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        originalName: z.ZodString;
        messageId: z.ZodString;
        preview: z.ZodString;
        room: z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            kind: z.ZodEnum<{
                ANNOUNCEMENT: "ANNOUNCEMENT";
                CHAT: "CHAT";
                PRIVATE: "PRIVATE";
                GROUP: "GROUP";
                PLUGIN: "PLUGIN";
            }>;
        }, z.core.$strip>;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type SearchPeoplePage = z.infer<typeof searchPeoplePageSchema>;
export type SearchRoomsPage = z.infer<typeof searchRoomsPageSchema>;
export type SearchMessagesPage = z.infer<typeof searchMessagesPageSchema>;
export type SearchFilesPage = z.infer<typeof searchFilesPageSchema>;
/** Grouped Spotlight response for `GET /search`. */
export declare const globalSearchResponseSchema: z.ZodObject<{
    people: z.ZodObject<{
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            email: z.ZodEmail;
            name: z.ZodNullable<z.ZodString>;
            avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            privateRoomId: z.ZodNullable<z.ZodString>;
        }, z.core.$strict>>;
        nextCursor: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    rooms: z.ZodObject<{
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            name: z.ZodString;
            kind: z.ZodEnum<{
                ANNOUNCEMENT: "ANNOUNCEMENT";
                CHAT: "CHAT";
                PRIVATE: "PRIVATE";
                GROUP: "GROUP";
                PLUGIN: "PLUGIN";
            }>;
            archivedAt: z.ZodNullable<z.ZodString>;
            plugin: z.ZodNullable<z.ZodObject<{
                id: z.ZodString;
                type: z.ZodString;
            }, z.core.$strip>>;
        }, z.core.$strip>>;
        nextCursor: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    messages: z.ZodObject<{
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            roomId: z.ZodString;
            parentId: z.ZodNullable<z.ZodString>;
            title: z.ZodNullable<z.ZodString>;
            bodyPreview: z.ZodString;
            createdAt: z.ZodString;
            room: z.ZodObject<{
                id: z.ZodString;
                name: z.ZodString;
                kind: z.ZodEnum<{
                    ANNOUNCEMENT: "ANNOUNCEMENT";
                    CHAT: "CHAT";
                    PRIVATE: "PRIVATE";
                    GROUP: "GROUP";
                    PLUGIN: "PLUGIN";
                }>;
            }, z.core.$strip>;
            author: z.ZodObject<{
                id: z.ZodString;
                email: z.ZodEmail;
                name: z.ZodNullable<z.ZodString>;
                avatarUpdatedAt: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
            }, z.core.$strip>;
        }, z.core.$strip>>;
        nextCursor: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
    files: z.ZodObject<{
        items: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            originalName: z.ZodString;
            messageId: z.ZodString;
            preview: z.ZodString;
            room: z.ZodObject<{
                id: z.ZodString;
                name: z.ZodString;
                kind: z.ZodEnum<{
                    ANNOUNCEMENT: "ANNOUNCEMENT";
                    CHAT: "CHAT";
                    PRIVATE: "PRIVATE";
                    GROUP: "GROUP";
                    PLUGIN: "PLUGIN";
                }>;
            }, z.core.$strip>;
        }, z.core.$strip>>;
        nextCursor: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type GlobalSearchResponse = z.infer<typeof globalSearchResponseSchema>;
