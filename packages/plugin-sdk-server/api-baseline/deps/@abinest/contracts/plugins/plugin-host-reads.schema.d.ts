import { z } from "zod";
export declare const pluginUserSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodString>;
    bot: z.ZodBoolean;
}, z.core.$strict>;
export type PluginUser = z.infer<typeof pluginUserSchema>;
export declare const pluginMemberSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodNullable<z.ZodString>;
    avatarUpdatedAt: z.ZodNullable<z.ZodString>;
    bot: z.ZodBoolean;
    role: z.ZodEnum<{
        ADMIN: "ADMIN";
        MEMBER: "MEMBER";
    }>;
}, z.core.$strict>;
export type PluginMember = z.infer<typeof pluginMemberSchema>;
export declare const pluginProjectSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    slug: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type PluginProject = z.infer<typeof pluginProjectSchema>;
export declare const pluginRoomSchema: z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodEnum<{
        ANNOUNCEMENT: "ANNOUNCEMENT";
        CHAT: "CHAT";
        PRIVATE: "PRIVATE";
        GROUP: "GROUP";
        PLUGIN: "PLUGIN";
    }>;
    name: z.ZodNullable<z.ZodString>;
    archived: z.ZodBoolean;
    projectId: z.ZodNullable<z.ZodString>;
    plugin: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strict>;
export type PluginRoom = z.infer<typeof pluginRoomSchema>;
export declare const pluginLookupIdSchema: z.ZodString;
export declare const pluginUserIdsSchema: z.ZodArray<z.ZodString>;
export declare const pluginUserSearchQuerySchema: z.ZodString;
export declare const pluginUserPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodString>;
        bot: z.ZodBoolean;
    }, z.core.$strict>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type PluginUserPage = z.infer<typeof pluginUserPageSchema>;
export declare const pluginMemberPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodNullable<z.ZodString>;
        avatarUpdatedAt: z.ZodNullable<z.ZodString>;
        bot: z.ZodBoolean;
        role: z.ZodEnum<{
            ADMIN: "ADMIN";
            MEMBER: "MEMBER";
        }>;
    }, z.core.$strict>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type PluginMemberPage = z.infer<typeof pluginMemberPageSchema>;
