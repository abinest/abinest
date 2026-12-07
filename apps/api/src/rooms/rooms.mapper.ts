import {
  derivedGroupName,
  type Directory,
  type DirectoryDirectRoom,
  type DirectoryGroupRoom,
  type DirectoryPrivateRoom,
  ErrorCode,
  type MessageAuthor,
  type Room,
  type RoomParticipant,
  type RoomPlugin,
  type WorkspaceRoom,
  type WorkspaceRoomKind,
} from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";

import { type Departure } from "./room-access";

export const messageAuthorSelect = {
  id: true,
  email: true,
  name: true,
  avatarUpdatedAt: true,
} satisfies Prisma.UserSelect;

export const activeParticipantsInclude = {
  where: { leftAt: null },
  include: { user: { select: messageAuthorSelect } },
} satisfies Prisma.Room$participantsArgs;

export const roomDetailInclude = {
  workspace: { include: { project: { select: { slug: true } } } },
  participants: activeParticipantsInclude,
} satisfies Prisma.RoomInclude;

/** A frozen view must not follow later renames, and the slug is derived from the name. */
const DEPARTED_GROUP_SLUG = "group";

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

export function groupDisplayName(
  storedName: string | null,
  participants: ParticipantRow[],
  callerId: string,
): string {
  return (
    storedName ??
    derivedGroupName(
      participants.map((row) => ({ id: row.userId, email: row.user.email, name: row.user.name })),
      callerId,
    )
  );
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

export function toRoomPlugin(room: {
  id: string;
  kind: Room["kind"];
  pluginId: string | null;
  pluginRoomType: string | null;
}): RoomPlugin | null {
  if (room.kind !== "PLUGIN") {
    return null;
  }
  if (room.pluginId === null || room.pluginRoomType === null) {
    throw new AppException(ErrorCode.INTERNAL_ERROR, {
      detail: `Plugin room ${room.id} has no plugin identity.`,
    });
  }
  return { id: room.pluginId, type: room.pluginRoomType };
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
    kind: WorkspaceRoomKind;
    pluginId: string | null;
    pluginRoomType: string | null;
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
    plugin: toRoomPlugin(row),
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
    pluginId: string | null;
    pluginRoomType: string | null;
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
    plugin: toRoomPlugin(room),
    workspaceId: room.workspaceId,
    projectSlug: room.workspace?.project.slug ?? null,
    archivedAt: isDirect ? null : (room.archivedAt?.toISOString() ?? null),
    hiddenAt: isDirect ? (cursor.hiddenAt?.toISOString() ?? null) : null,
    lastReadAt: isDirect ? (cursor.lastReadAt?.toISOString() ?? null) : null,
    unreadCount: cursor.unreadCount,
    lastReadSequence: cursor.lastReadSequence,
    lastMessageSequence: room.lastMessageSequence,
    mutedAt: cursor.mutedAt?.toISOString() ?? null,
    leftAt: null,
    otherUser: room.kind === "PRIVATE" && other ? toMessageAuthor(other.user) : null,
    participants: room.kind === "PLUGIN" ? [] : room.participants.map(toRoomParticipant),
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
    leftAt: null,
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
    leftAt: null,
    participants: room.participants.map((row) => toMessageAuthor(row.user)),
  };
}

interface DepartedCursor {
  hiddenAt: Date | null;
  lastReadAt: Date | null;
  mutedAt: Date | null;
}

export function toDepartedDirectoryRoom(
  roomId: string,
  mine: DepartedCursor,
  departure: Departure,
): DirectoryGroupRoom {
  return {
    id: roomId,
    name: departure.nameAtLeave,
    customName: null,
    slug: DEPARTED_GROUP_SLUG,
    kind: "GROUP",
    hiddenAt: mine.hiddenAt?.toISOString() ?? null,
    lastReadAt: mine.lastReadAt?.toISOString() ?? null,
    unreadCount: 0,
    lastReadSequence: departure.leftSequence,
    mutedAt: mine.mutedAt?.toISOString() ?? null,
    leftAt: departure.leftAt.toISOString(),
    participants: [],
  };
}

export function toDepartedRoom(
  room: { id: string; createdAt: Date },
  mine: DepartedCursor,
  departure: Departure,
): Room {
  const { name, customName, slug, kind, hiddenAt, lastReadAt, mutedAt, leftAt } =
    toDepartedDirectoryRoom(room.id, mine, departure);
  return {
    id: room.id,
    name,
    customName,
    slug,
    kind,
    plugin: null,
    workspaceId: null,
    projectSlug: null,
    archivedAt: null,
    hiddenAt,
    lastReadAt,
    unreadCount: 0,
    lastReadSequence: departure.leftSequence,
    lastMessageSequence: departure.leftSequence,
    mutedAt,
    leftAt,
    otherUser: null,
    participants: [],
    createdAt: room.createdAt.toISOString(),
    updatedAt: departure.leftAt.toISOString(),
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
