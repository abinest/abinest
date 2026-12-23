import { z } from "zod";
export declare const createWorkspaceSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strict>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export declare const updateWorkspaceSchema: z.ZodObject<{
    name: z.ZodString;
}, z.core.$strict>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export declare const reorderWorkspacesSchema: z.ZodObject<{
    workspaceIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type ReorderWorkspacesInput = z.infer<typeof reorderWorkspacesSchema>;
export declare const workspaceSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    slug: z.ZodString;
    projectSlug: z.ZodString;
    position: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type Workspace = z.infer<typeof workspaceSchema>;
