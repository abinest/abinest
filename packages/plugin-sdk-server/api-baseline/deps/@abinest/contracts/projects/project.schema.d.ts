import { z } from "zod";
/** Project membership role. Distinct from the platform `UserRole`. */
export declare const membershipRoleSchema: z.ZodEnum<{
    ADMIN: "ADMIN";
    MEMBER: "MEMBER";
}>;
export type MembershipRole = z.infer<typeof membershipRoleSchema>;
/** Changes an existing project membership's role. Does not create or remove one. */
export declare const updateMembershipRoleSchema: z.ZodObject<{
    role: z.ZodEnum<{
        ADMIN: "ADMIN";
        MEMBER: "MEMBER";
    }>;
}, z.core.$strict>;
export type UpdateMembershipRoleInput = z.infer<typeof updateMembershipRoleSchema>;
export declare const PROJECT_SORTABLE_FIELDS: readonly ["createdAt", "name"];
export type ProjectSortField = (typeof PROJECT_SORTABLE_FIELDS)[number];
export declare const projectSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    slug: z.ZodString;
    membershipRole: z.ZodEnum<{
        ADMIN: "ADMIN";
        MEMBER: "MEMBER";
    }>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type Project = z.infer<typeof projectSchema>;
export declare const projectListQuerySchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    sort: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<import("../pagination/pagination.schema").SortItem<"name" | "createdAt">[], string | undefined>>;
    filter: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
}, z.core.$strip>;
export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;
export declare const projectListPageSchema: z.ZodObject<{
    data: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        slug: z.ZodString;
        membershipRole: z.ZodEnum<{
            ADMIN: "ADMIN";
            MEMBER: "MEMBER";
        }>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
    hasMore: z.ZodBoolean;
}, z.core.$strip>;
export type ProjectListPage = z.infer<typeof projectListPageSchema>;
export declare const createProjectSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodUnion<readonly [z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>, z.ZodNull]>>;
}, z.core.$strict>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export declare const updateProjectSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodUnion<readonly [z.ZodPipe<z.ZodString, z.ZodTransform<string | null, string>>, z.ZodNull]>>;
}, z.core.$strict>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
