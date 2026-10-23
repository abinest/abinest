import { z } from "zod";

export const createWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;

export const updateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;

export const reorderWorkspacesSchema = z
  .object({
    workspaceIds: z.array(z.string().min(1)),
  })
  .strict()
  .refine((value) => new Set(value.workspaceIds).size === value.workspaceIds.length, {
    message: "workspaceIds must be unique.",
    path: ["workspaceIds"],
  });

export type ReorderWorkspacesInput = z.infer<typeof reorderWorkspacesSchema>;

export const workspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  projectSlug: z.string(),
  position: z.number().int().nonnegative(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Workspace = z.infer<typeof workspaceSchema>;
