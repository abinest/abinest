import { z } from "zod";

import {
  createCursorPageSchema,
  cursorSchema,
  MAX_PAGE_LIMIT,
  MIN_PAGE_LIMIT,
} from "../pagination/pagination.schema";
import { membershipRoleSchema } from "../projects/project.schema";
import { roomKindSchema, roomPluginSchema } from "../rooms/room.schema";

export const pluginUserSchema = z
  .object({
    id: z.string(),
    email: z.email(),
    name: z.string().nullable(),
    avatarUpdatedAt: z.string().datetime().nullable(),
    bot: z.boolean(),
  })
  .strict();

export type PluginUser = z.infer<typeof pluginUserSchema>;

export const pluginMemberSchema = pluginUserSchema.extend({ role: membershipRoleSchema }).strict();

export type PluginMember = z.infer<typeof pluginMemberSchema>;

export const pluginProjectSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    description: z.string().nullable(),
  })
  .strict();

export type PluginProject = z.infer<typeof pluginProjectSchema>;

export const pluginRoomSchema = z
  .object({
    id: z.string(),
    kind: roomKindSchema,
    name: z.string().nullable(),
    archived: z.boolean(),
    projectId: z.string().nullable(),
    plugin: roomPluginSchema.nullable(),
  })
  .strict();

export type PluginRoom = z.infer<typeof pluginRoomSchema>;

export const pluginLookupIdSchema = z.string().min(1);

export const pluginUserIdsSchema = z.array(pluginLookupIdSchema).min(1).max(100);

export const pluginUserSearchQuerySchema = z.string().trim().min(2).max(120);

// Not `createLimitSchema`: that coerces query strings, which would type `limit` as unknown for plugin authors.
export const pluginPageInputSchema = z
  .object({
    cursor: cursorSchema.optional(),
    limit: z.number().int().min(MIN_PAGE_LIMIT).max(MAX_PAGE_LIMIT).default(50),
  })
  .strict();

export type PluginPageInput = z.input<typeof pluginPageInputSchema>;

export const pluginUserPageSchema = createCursorPageSchema(pluginUserSchema);

export type PluginUserPage = z.infer<typeof pluginUserPageSchema>;

export const pluginMemberPageSchema = createCursorPageSchema(pluginMemberSchema);

export type PluginMemberPage = z.infer<typeof pluginMemberPageSchema>;
