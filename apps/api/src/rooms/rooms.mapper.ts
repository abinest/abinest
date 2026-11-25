import {
  type Directory,
  type DirectoryGroupRoom,
  type DirectoryPrivateRoom,
  type MessageAuthor,
  type Room,
  type RoomParticipant,
  type WorkspaceRoom,
} from "@abinest/contracts";

import { type Prisma } from "../generated/prisma/client";

export const messageAuthorSelect = {
  id: true,
  email: true,
  name: true,
  avatarUpdatedAt: true,
} satisfies Prisma.UserSelect;

export const roomDetailInclude = {
  workspace: { include: { project: { select: { slug: true } } } },
  participants: { include: { user: { select: messageAuthorSelect } } },
} satisfies Prisma.RoomInclude;

export type RoomDetail = Prisma.RoomGetPayload<{ include: typeof roomDetailInclude }>;

interface AuthorRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | null;
}

interface ParticipantRow {
  userId: string;
  role: "OWNER" | "MEMBER" | null;
  lastReadAt?: Date | null;
  lastReadSequence?: number;
  hiddenAt?: Date | null;
  mutedAt?: Date | null;
  user: AuthorRow;
}

export function toMessageAuthor(user: AuthorRow): MessageAuthor {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUpdatedAt: user.avatarUpdatedAt?.toISOString() ?? null,
  };
}

export function toRoomParticipant(row: ParticipantRow): RoomParticipant {
  return {
    userId: row.userId,
    email: row.user.email,
    name: row.user.name,
    avatarUpdatedAt: row.user.avatarUpdatedAt?.toISOString() ?? null,
    role: row.role,
  };
}

export function toDirectoryWorkspaceRoom(
  row: {
    id: string;
    name: string;
    slug: string;
    kind: "ANNOUNCEMENT" | "CHAT";
    position: number | null;
    archivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  cursor: { unreadCount: number; lastReadSequence: number; mutedAt: Date | null },
): WorkspaceRoom {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    kind: row.kind,
    position: row.position,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    unreadCount: cursor.unreadCount,
    lastReadSequence: cursor.lastReadSequence,
    mutedAt: cursor.mutedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toRoom(
  room: {
    id: string;
    name: string;
    slug: string;
    kind: Room["kind"];
    workspaceId: string | null;
    archivedAt: Date | null;
    lastMessageSequence: number;
    createdAt: Date;
    updatedAt: Date;
    workspace?: { project: { slug: string } } | null;
    participants: ParticipantRow[];
  },
  callerId: string,
  cursor: {
    unreadCount: number;
    lastReadSequence: number;
    lastReadAt: Date | null;
    hiddenAt: Date | null;
    mutedAt: Date | null;
  },
): Room {
  const isDirect = room.kind === "PRIVATE" || room.kind === "GROUP";
  const other = room.participants.find((row) => row.userId !== callerId);

  return {
    id: room.id,
    name: room.name,
    slug: room.slug,
    kind: room.kind,
    workspaceId: room.workspaceId,
    projectSlug: room.workspace?.project.slug ?? null,
    archivedAt: isDirect ? null : (room.archivedAt?.toISOString() ?? null),
    hiddenAt: isDirect ? (cursor.hiddenAt?.toISOString() ?? null) : null,
    lastReadAt: isDirect ? (cursor.lastReadAt?.toISOString() ?? null) : null,
    unreadCount: cursor.unreadCount,
    lastReadSequence: cursor.lastReadSequence,
    lastMessageSequence: room.lastMessageSequence,
    mutedAt: cursor.mutedAt?.toISOString() ?? null,
    otherUser: room.kind === "PRIVATE" && other ? toMessageAuthor(other.user) : null,
    participants: room.participants.map(toRoomParticipant),
    createdAt: room.createdAt.toISOString(),
    updatedAt: room.updatedAt.toISOString(),
  };
}

export function toDirectoryPrivateRoom(
  room: { id: string; participants: ParticipantRow[] },
  mine: {
    hiddenAt: Date | null;
    lastReadAt: Date | null;
    lastReadSequence: number;
    mutedAt?: Date | null;
  },
  callerId: string,
  unreadCount: number,
): DirectoryPrivateRoom | null {
  const other = room.participants.find((row) => row.userId !== callerId);
  if (!other) {
    return null;
  }

  return {
    id: room.id,
    kind: "PRIVATE",
    hiddenAt: mine.hiddenAt?.toISOString() ?? null,
    lastReadAt: mine.lastReadAt?.toISOString() ?? null,
    unreadCount,
    lastReadSequence: mine.lastReadSequence,
    mutedAt: mine.mutedAt?.toISOString() ?? null,
    otherUser: toMessageAuthor(other.user),
    participants: room.participants.map((row) => toMessageAuthor(row.user)),
  };
}

export function toDirectoryGroupRoom(
  room: { id: string; name: string; slug: string; participants: ParticipantRow[] },
  mine: {
    hiddenAt: Date | null;
    lastReadAt: Date | null;
    lastReadSequence: number;
    mutedAt?: Date | null;
  },
  unreadCount: number,
): DirectoryGroupRoom {
  return {
    id: room.id,
    name: room.name,
    slug: room.slug,
    kind: "GROUP",
    hiddenAt: mine.hiddenAt?.toISOString() ?? null,
    lastReadAt: mine.lastReadAt?.toISOString() ?? null,
    unreadCount,
    lastReadSequence: mine.lastReadSequence,
    mutedAt: mine.mutedAt?.toISOString() ?? null,
    participants: room.participants.map((row) => toMessageAuthor(row.user)),
  };
}

export function toDirectory(input: {
  projects: {
    role: "ADMIN" | "MEMBER";
    project: {
      id: string;
      name: string;
      slug: string;
      workspaces: {
        id: string;
        name: string;
        slug: string;
        position: number;
        rooms: WorkspaceRoom[];
      }[];
    };
  }[];
  privateRooms: DirectoryPrivateRoom[];
  groupRooms: DirectoryGroupRoom[];
}): Directory {
  return {
    projects: input.projects.map((row) => ({
      id: row.project.id,
      name: row.project.name,
      slug: row.project.slug,
      membershipRole: row.role,
      workspaces: row.project.workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        position: workspace.position,
        rooms: workspace.rooms,
      })),
    })),
    privateRooms: input.privateRooms,
    groupRooms: input.groupRooms,
  };
}
