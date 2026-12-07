import { z } from "zod";

import { pluginIdSchema, pluginRoomTypeNameSchema } from "../plugins/plugin.schema";

export const roomKindSchema = z.enum(["ANNOUNCEMENT", "CHAT", "PRIVATE", "GROUP", "PLUGIN"]);

export type RoomKind = z.infer<typeof roomKindSchema>;

export const workspaceRoomKindSchema = z.enum(["ANNOUNCEMENT", "CHAT", "PLUGIN"]);

export type WorkspaceRoomKind = z.infer<typeof workspaceRoomKindSchema>;

export const roomPluginSchema = z.object({
  id: z.string(),
  type: z.string(),
});

export type RoomPlugin = z.infer<typeof roomPluginSchema>;

export const messageAuthorSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  /** Null when the author has no avatar; ISO datetime or Date when set. */
  avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
});

export type MessageAuthor = z.infer<typeof messageAuthorSchema>;

export const roomParticipantSchema = z.object({
  userId: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  /** Null when the person has no avatar; ISO datetime or Date when set. */
  avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
});

export type RoomParticipant = z.infer<typeof roomParticipantSchema>;

export const workspaceRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  kind: workspaceRoomKindSchema,
  plugin: roomPluginSchema.nullable(),
  position: z.number().int().nonnegative().nullable(),
  archivedAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorkspaceRoom = z.infer<typeof workspaceRoomSchema>;

const workspaceRoomNameSchema = z.string().trim().min(1).max(120);

export const createWorkspaceRoomSchema = z.discriminatedUnion("kind", [
  z
    .object({
      name: workspaceRoomNameSchema,
      kind: workspaceRoomKindSchema.extract(["ANNOUNCEMENT", "CHAT"]),
    })
    .strict(),
  z
    .object({
      name: workspaceRoomNameSchema,
      kind: z.literal("PLUGIN"),
      pluginId: pluginIdSchema,
      pluginRoomType: pluginRoomTypeNameSchema,
    })
    .strict(),
]);

export type CreateWorkspaceRoomInput = z.infer<typeof createWorkspaceRoomSchema>;

export const updateWorkspaceRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
  })
  .strict();

export type UpdateWorkspaceRoomInput = z.infer<typeof updateWorkspaceRoomSchema>;

export const reorderWorkspaceRoomsSchema = z
  .object({
    roomIds: z.array(z.string().min(1)),
  })
  .strict()
  .refine((value) => new Set(value.roomIds).size === value.roomIds.length, {
    message: "roomIds must be unique.",
    path: ["roomIds"],
  });

export type ReorderWorkspaceRoomsInput = z.infer<typeof reorderWorkspaceRoomsSchema>;

/** Path params for idempotent `PUT /rooms/private/:userId` (no request body). */
export const openPrivateRoomParamsSchema = z
  .object({
    userId: z.string().min(1),
  })
  .strict();

export type OpenPrivateRoomParams = z.infer<typeof openPrivateRoomParamsSchema>;

const groupRoomNameSchema = z
  .string()
  .trim()
  .max(120)
  .transform((value) => (value.length > 0 ? value : null))
  .nullable();

export const createGroupRoomSchema = z
  .object({
    name: groupRoomNameSchema.optional().transform((value) => value ?? null),
    userIds: z.array(z.string().min(1)).min(2),
  })
  .strict()
  .refine((value) => new Set(value.userIds).size === value.userIds.length, {
    message: "userIds must be unique.",
    path: ["userIds"],
  });

export type CreateGroupRoomInput = z.infer<typeof createGroupRoomSchema>;

export type CreateGroupRoomBody = z.input<typeof createGroupRoomSchema>;

export const renameGroupRoomSchema = z
  .object({
    name: groupRoomNameSchema,
  })
  .strict();

export type RenameGroupRoomInput = z.infer<typeof renameGroupRoomSchema>;

export const addRoomParticipantSchema = z
  .object({
    userId: z.string().min(1),
  })
  .strict();

export type AddRoomParticipantInput = z.infer<typeof addRoomParticipantSchema>;

export const hideRoomSchema = z
  .object({
    hidden: z.boolean(),
  })
  .strict();

export type HideRoomInput = z.infer<typeof hideRoomSchema>;

export const muteRoomSchema = z
  .object({
    muted: z.boolean(),
  })
  .strict();

export type MuteRoomInput = z.infer<typeof muteRoomSchema>;

export const markRoomReadSchema = z
  .object({
    throughSequence: z.number().int().positive().optional(),
  })
  .strict();

export type MarkRoomReadInput = z.infer<typeof markRoomReadSchema>;

export const directoryQuerySchema = z
  .object({
    includeHidden: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
  })
  .strict();

export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;

export const directoryWorkspaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  position: z.number().int().nonnegative(),
  rooms: z.array(workspaceRoomSchema),
});

export type DirectoryWorkspace = z.infer<typeof directoryWorkspaceSchema>;

export const directoryProjectSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  membershipRole: z.enum(["ADMIN", "MEMBER"]),
  workspaces: z.array(directoryWorkspaceSchema),
});

export type DirectoryProject = z.infer<typeof directoryProjectSchema>;

export const directoryPrivateRoomSchema = z.object({
  id: z.string(),
  kind: z.literal("PRIVATE"),
  hiddenAt: z.string().datetime().nullable(),
  lastReadAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  leftAt: z.string().datetime().nullable(),
  otherUser: messageAuthorSchema,
  participants: z.array(messageAuthorSchema),
});

export type DirectoryPrivateRoom = z.infer<typeof directoryPrivateRoomSchema>;

export const directoryGroupRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  customName: z.string().nullable(),
  slug: z.string(),
  kind: z.literal("GROUP"),
  hiddenAt: z.string().datetime().nullable(),
  lastReadAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  leftAt: z.string().datetime().nullable(),
  participants: z.array(messageAuthorSchema),
});

export type DirectoryGroupRoom = z.infer<typeof directoryGroupRoomSchema>;

export const directoryDirectRoomSchema = z.discriminatedUnion("kind", [
  directoryPrivateRoomSchema,
  directoryGroupRoomSchema,
]);

export type DirectoryDirectRoom = z.infer<typeof directoryDirectRoomSchema>;

export const directorySchema = z.object({
  projects: z.array(directoryProjectSchema),
  directRooms: z.array(directoryDirectRoomSchema),
});

export type Directory = z.infer<typeof directorySchema>;

export const roomSchema = z.object({
  id: z.string(),
  name: z.string(),
  customName: z.string().nullable(),
  slug: z.string(),
  kind: roomKindSchema,
  plugin: roomPluginSchema.nullable(),
  workspaceId: z.string().nullable(),
  projectSlug: z.string().nullable(),
  archivedAt: z.string().datetime().nullable(),
  hiddenAt: z.string().datetime().nullable(),
  lastReadAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  lastMessageSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  leftAt: z.string().datetime().nullable(),
  otherUser: messageAuthorSchema.nullable(),
  participants: z.array(roomParticipantSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Room = z.infer<typeof roomSchema>;
