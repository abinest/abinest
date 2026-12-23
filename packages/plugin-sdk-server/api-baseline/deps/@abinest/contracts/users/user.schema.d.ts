import { z } from "zod";
/**
 * Admin user-management contracts. The response reuses the public user fields
 * (no password hash) with the dates the admin API always returns as ISO strings.
 */
export declare const ADMIN_USER_SORTABLE_FIELDS: readonly ["createdAt", "email"];
export type AdminUserSortField = (typeof ADMIN_USER_SORTABLE_FIELDS)[number];
export declare const adminUserListFilterSchema: z.ZodObject<{
    role: z.ZodOptional<z.ZodEnum<{
        USER: "USER";
        ADMIN: "ADMIN";
    }>>;
    email: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type AdminUserListFilter = z.infer<typeof adminUserListFilterSchema>;
export declare const adminUserListQuerySchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    sort: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<import("../pagination/pagination.schema").SortItem<"email" | "createdAt">[], string | undefined>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>> | z.ZodOptional<z.ZodObject<{
        role: z.ZodOptional<z.ZodEnum<{
            USER: "USER";
            ADMIN: "ADMIN";
        }>>;
        email: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;
export declare const adminUserSchema: z.ZodObject<{
    email: z.ZodEmail;
    name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    role: z.ZodEnum<{
        USER: "USER";
        ADMIN: "ADMIN";
    }>;
    id: z.ZodString;
    emailVerified: z.ZodBoolean;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strict>;
export type AdminUser = z.infer<typeof adminUserSchema>;
export declare const adminUserListPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        email: z.ZodEmail;
        name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        role: z.ZodEnum<{
            USER: "USER";
            ADMIN: "ADMIN";
        }>;
        id: z.ZodString;
        emailVerified: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strict>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type AdminUserListPage = z.infer<typeof adminUserListPageSchema>;
export declare const updateAdminUserSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    role: z.ZodOptional<z.ZodEnum<{
        USER: "USER";
        ADMIN: "ADMIN";
    }>>;
}, z.core.$strict>;
export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;
