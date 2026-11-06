import { z } from "zod";

export const roomKindSchema = z.enum(["ANNOUNCEMENT", "CHAT", "PRIVATE", "GROUP"]);

export type RoomKind = z.infer<typeof roomKindSchema>;

export const workspaceRoomKindSchema = z.enum(["ANNOUNCEMENT", "CHAT"]);

export type WorkspaceRoomKind = z.infer<typeof workspaceRoomKindSchema>;

export const roomParticipantRoleSchema = z.enum(["OWNER", "MEMBER"]);

export type RoomParticipantRole = z.infer<typeof roomParticipantRoleSchema>;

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
  /** Null when the roster comes from project membership, not a room role. */
  role: roomParticipantRoleSchema.nullable(),
});

export type RoomParticipant = z.infer<typeof roomParticipantSchema>;

export const workspaceRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  kind: workspaceRoomKindSchema,
  position: z.number().int().nonnegative().nullable(),
  archivedAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type WorkspaceRoom = z.infer<typeof workspaceRoomSchema>;

export const createWorkspaceRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    kind: workspaceRoomKindSchema,
  })
  .strict();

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

/** Query for `GET /rooms/private?search=` — trimmed, 2–120 characters. */
export const privateUserSearchQuerySchema = z
  .object({
    search: z.string().trim().min(2).max(120),
  })
  .strict();

export type PrivateUserSearchQuery = z.infer<typeof privateUserSearchQuerySchema>;

/** Public user fields returned next to optional private-room context. */
export const privateUserSearchUserSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  avatarUpdatedAt: z.union([z.string(), z.date()]).nullable(),
});

export type PrivateUserSearchUser = z.infer<typeof privateUserSearchUserSchema>;

export const createGroupRoomSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    userIds: z.array(z.string().min(1)).min(2),
  })
  .strict()
  .refine((value) => new Set(value.userIds).size === value.userIds.length, {
    message: "userIds must be unique.",
    path: ["userIds"],
  });

export type CreateGroupRoomInput = z.infer<typeof createGroupRoomSchema>;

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
  otherUser: messageAuthorSchema,
  participants: z.array(messageAuthorSchema),
});

export type DirectoryPrivateRoom = z.infer<typeof directoryPrivateRoomSchema>;

export const directoryGroupRoomSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  kind: z.literal("GROUP"),
  hiddenAt: z.string().datetime().nullable(),
  lastReadAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  participants: z.array(messageAuthorSchema),
});

export type DirectoryGroupRoom = z.infer<typeof directoryGroupRoomSchema>;

export const directorySchema = z.object({
  projects: z.array(directoryProjectSchema),
  privateRooms: z.array(directoryPrivateRoomSchema),
  groupRooms: z.array(directoryGroupRoomSchema),
});

export type Directory = z.infer<typeof directorySchema>;

export const roomSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  kind: roomKindSchema,
  workspaceId: z.string().nullable(),
  projectSlug: z.string().nullable(),
  archivedAt: z.string().datetime().nullable(),
  hiddenAt: z.string().datetime().nullable(),
  lastReadAt: z.string().datetime().nullable(),
  unreadCount: z.number().int().nonnegative(),
  lastReadSequence: z.number().int().nonnegative(),
  lastMessageSequence: z.number().int().nonnegative(),
  mutedAt: z.string().datetime().nullable(),
  otherUser: messageAuthorSchema.nullable(),
  participants: z.array(roomParticipantSchema),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Room = z.infer<typeof roomSchema>;

export const privateUserSearchItemSchema = z.object({
  user: privateUserSearchUserSchema,
  room: roomSchema.nullable(),
});

export type PrivateUserSearchItem = z.infer<typeof privateUserSearchItemSchema>;

export const privateUserSearchResponseSchema = z.object({
  data: z.array(privateUserSearchItemSchema),
});

export type PrivateUserSearchResponse = z.infer<typeof privateUserSearchResponseSchema>;
