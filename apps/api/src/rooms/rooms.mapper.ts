import {
  type Directory,
  type DirectoryDirectRoom,
  type DirectoryGroupRoom,
  type DirectoryPrivateRoom,
  ErrorCode,
  type MessageAuthor,
  type Room,
  type RoomParticipant,
  type WorkspaceRoom,
} from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";

const GROUP_NAME_VISIBLE_PARTICIPANTS = 3;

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

function personLabel(user: AuthorRow): string {
  const name = user.name?.trim() ?? "";
  return name.length > 0 ? name : user.email;
}

function compareRosterOrder(left: ParticipantRow, right: ParticipantRow): number {
  const leftName = left.user.name;
  const rightName = right.user.name;
  if (leftName !== rightName) {
    if (leftName === null) {
      return 1;
    }
    if (rightName === null) {
      return -1;
    }
    return leftName.localeCompare(rightName);
  }
  return left.user.email.localeCompare(right.user.email) || left.userId.localeCompare(right.userId);
}

export function groupDisplayName(
  storedName: string | null,
  participants: ParticipantRow[],
  callerId: string,
): string {
  if (storedName !== null) {
    return storedName;
  }
  const ordered = [...participants].sort(compareRosterOrder);
  const others = ordered.filter((row) => row.userId !== callerId);
  if (others.length === 0) {
    const self = ordered.find((row) => row.userId === callerId);
    return self ? personLabel(self.user) : "";
  }
  const shown = others
    .slice(0, GROUP_NAME_VISIBLE_PARTICIPANTS)
    .map((row) => personLabel(row.user));
  const hidden = others.length - shown.length;
  return hidden > 0 ? `${shown.join(", ")} +${hidden}` : shown.join(", ");
}

/** Only GROUP rooms may store a null name. */
export function storedRoomName(room: { id: string; name: string | null }): string {
  if (room.name === null) {
    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: `Room ${room.id} has no name.`,
    });
  }
  return room.name;
}

export function toRoomParticipant(row: ParticipantRow): RoomParticipant {
  return {
    userId: row.userId,
    email: row.user.email,
    name: row.user.name,
    avatarUpdatedAt: row.user.avatarUpdatedAt?.toISOString() ?? null,
  };
}

export function toDirectoryWorkspaceRoom(
  row: {
    id: string;
    name: string | null;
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
    name: storedRoomName(row),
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
    name: string | null;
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

  const isGroup = room.kind === "GROUP";

  return {
    id: room.id,
    name: isGroup ? groupDisplayName(room.name, room.participants, callerId) : storedRoomName(room),
    customName: isGroup ? room.name : null,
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
  room: { id: string; name: string | null; slug: string; participants: ParticipantRow[] },
  mine: {
    hiddenAt: Date | null;
    lastReadAt: Date | null;
    lastReadSequence: number;
    mutedAt?: Date | null;
  },
  callerId: string,
  unreadCount: number,
): DirectoryGroupRoom {
  return {
    id: room.id,
    name: groupDisplayName(room.name, room.participants, callerId),
    customName: room.name,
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
  directRooms: DirectoryDirectRoom[];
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
    directRooms: input.directRooms,
  };
}
