import { z } from "zod";

import { createCursorPageSchema, createCursorQuerySchema } from "../pagination/pagination.schema";

/** Project membership role. Distinct from the platform `UserRole`. */
export const membershipRoleSchema = z.enum(["ADMIN", "MEMBER"]);

export type MembershipRole = z.infer<typeof membershipRoleSchema>;

/** Changes an existing project membership's role. Does not create or remove one. */
export const updateMembershipRoleSchema = z
  .object({
    role: membershipRoleSchema,
  })
  .strict();

export type UpdateMembershipRoleInput = z.infer<typeof updateMembershipRoleSchema>;

export const PROJECT_SORTABLE_FIELDS = ["createdAt", "name"] as const;

export type ProjectSortField = (typeof PROJECT_SORTABLE_FIELDS)[number];

const projectDescriptionSchema = z
  .union([
    z
      .string()
      .trim()
      .max(500)
      .transform((value) => (value === "" ? null : value)),
    z.null(),
  ])
  .optional();

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  slug: z.string(),
  membershipRole: membershipRoleSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Project = z.infer<typeof projectSchema>;

export const projectListQuerySchema = createCursorQuerySchema({
  sortableFields: PROJECT_SORTABLE_FIELDS,
});

export type ProjectListQuery = z.infer<typeof projectListQuerySchema>;

export const projectListPageSchema = createCursorPageSchema(projectSchema);

export type ProjectListPage = z.infer<typeof projectListPageSchema>;

export const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: projectDescriptionSchema,
  })
  .strict();

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: projectDescriptionSchema,
  })
  .strict()
  .refine((value) => value.name !== undefined || value.description !== undefined, {
    message: "At least one of name or description is required.",
  });

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
