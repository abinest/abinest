import { z } from "zod";

import { publicUserSchema, userRoleSchema } from "../auth/auth.schema";
import { createCursorPageSchema, createCursorQuerySchema } from "../pagination/pagination.schema";

/**
 * Admin user-management contracts. The response reuses the public user fields
 * (no password hash) with the dates the admin API always returns as ISO strings.
 */

export const ADMIN_USER_SORTABLE_FIELDS = ["createdAt", "email"] as const;

export type AdminUserSortField = (typeof ADMIN_USER_SORTABLE_FIELDS)[number];

export const adminUserListFilterSchema = z.object({
  role: userRoleSchema.optional(),
  email: z.string().trim().min(1).optional(),
});

export type AdminUserListFilter = z.infer<typeof adminUserListFilterSchema>;

export const adminUserListQuerySchema = createCursorQuerySchema({
  sortableFields: ADMIN_USER_SORTABLE_FIELDS,
  filter: adminUserListFilterSchema,
});

export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export const adminUserSchema = publicUserSchema
  .pick({
    id: true,
    email: true,
    name: true,
    role: true,
  })
  .extend({
    emailVerified: z.boolean(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export type AdminUser = z.infer<typeof adminUserSchema>;

export const adminUserListPageSchema = createCursorPageSchema(adminUserSchema);

export type AdminUserListPage = z.infer<typeof adminUserListPageSchema>;

export const updateAdminUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).nullable().optional(),
    role: userRoleSchema.optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.role !== undefined, {
    message: "At least one of name or role is required.",
  });

export type UpdateAdminUserInput = z.infer<typeof updateAdminUserSchema>;
