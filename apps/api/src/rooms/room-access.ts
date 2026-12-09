import { ErrorCode, type WorkspaceRoomKind } from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";
import { type Prisma, type RoomKind } from "../generated/prisma/client";
import { type PrismaService } from "../prisma/prisma.service";

export const WORKSPACE_ROOM_KINDS: RoomKind[] = ["ANNOUNCEMENT", "CHAT", "PLUGIN"];
export const PARTICIPANT_ROOM_KINDS: RoomKind[] = ["PRIVATE", "GROUP"];

export const PRIVATE_ROOM_NAME = "private";

export function isWorkspaceRoom<T extends { kind: RoomKind }>(
  room: T,
): room is T & { kind: WorkspaceRoomKind } {
  return WORKSPACE_ROOM_KINDS.includes(room.kind);
}

const visibleRoomInclude = {
  workspace: {
    include: { project: { select: { id: true, slug: true } } },
  },
} satisfies Prisma.RoomInclude;

export interface VisibleRoomParticipant {
  id: string;
  lastReadAt: Date | null;
  lastReadSequence: number;
  hiddenAt: Date | null;
  mutedAt: Date | null;
  leftAt: Date | null;
  leftSequence: number | null;
  nameAtLeave: string | null;
}

export type VisibleRoom = Prisma.RoomGetPayload<{ include: typeof visibleRoomInclude }> & {
  membershipRole?: "ADMIN" | "MEMBER";
  participant?: VisibleRoomParticipant;
};

type Db = Prisma.TransactionClient | PrismaService;

export interface Departure {
  leftAt: Date;
  leftSequence: number;
  nameAtLeave: string;
}

export function departureOf(
  participant:
    | { leftAt?: Date | null; leftSequence?: number | null; nameAtLeave?: string | null }
    | null
    | undefined,
): Departure | null {
  if (!participant?.leftAt) {
    return null;
  }
  const { leftAt, leftSequence, nameAtLeave } = participant;
  if (leftSequence == null || nameAtLeave == null) {
    throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "Departure data is incomplete." });
  }
  return { leftAt, leftSequence, nameAtLeave };
}

/**
 * A plugin room is visible only while its plugin is installed and enabled. A stopped or crashed
 * worker does not hide it. Every other kind passes.
 */
export async function isPluginRoomVisible(
  db: Db,
  room: { kind: RoomKind; pluginId: string | null },
): Promise<boolean> {
  if (room.kind !== "PLUGIN") {
    return true;
  }
  if (!room.pluginId) {
    return false;
  }
  const install = await db.pluginInstall.findUnique({
    where: { pluginId: room.pluginId },
    select: { enabled: true },
  });
  return install?.enabled === true;
}

/** The same rule as isPluginRoomVisible, for filtering a list with one query. */
export async function enabledPluginIds(db: Db): Promise<Set<string>> {
  const installs = await db.pluginInstall.findMany({
    where: { enabled: true },
    select: { pluginId: true },
  });
  return new Set(installs.map((install) => install.pluginId));
}

export function isListedRoom(
  room: { kind: RoomKind; pluginId: string | null },
  enabledPlugins: Set<string>,
): boolean {
  return room.kind !== "PLUGIN" || (room.pluginId !== null && enabledPlugins.has(room.pluginId));
}

/** Rooms the caller takes part in now. Departed group participants are treated as outsiders. */
export async function loadVisibleRoom(
  db: Db,
  userId: string,
  roomId: string,
): Promise<VisibleRoom> {
  const room = await loadReadableRoom(db, userId, roomId);
  if (departureOf(room.participant)) {
    throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
  }
  return room;
}

/** Same access as loadVisibleRoom, but a departed participant is told the group was left. */
export async function loadWritableRoom(
  db: Db,
  userId: string,
  roomId: string,
): Promise<VisibleRoom> {
  const room = await loadReadableRoom(db, userId, roomId);
  if (departureOf(room.participant)) {
    throw new AppException(ErrorCode.ROOM_LEFT, { detail: "You have left this group." });
  }
  return room;
}

/**
 * Also admits departed group participants, so callers MUST limit what they return to
 * departureOf(room.participant). Only read paths and personal settings may use it.
 */
export async function loadReadableRoom(
  db: Db,
  userId: string,
  roomId: string,
): Promise<VisibleRoom> {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: visibleRoomInclude,
  });
  if (!room) {
    throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
  }

  const participant = await db.roomParticipant.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: {
      id: true,
      lastReadAt: true,
      lastReadSequence: true,
      hiddenAt: true,
      mutedAt: true,
      leftAt: true,
      leftSequence: true,
      nameAtLeave: true,
    },
  });

  const membership = room.workspace
    ? await db.membership.findUnique({
        where: { projectId_userId: { projectId: room.workspace.projectId, userId } },
      })
    : null;
  const pluginVisible = await isPluginRoomVisible(db, room);

  if (WORKSPACE_ROOM_KINDS.includes(room.kind)) {
    if (!membership || !pluginVisible) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    return { ...room, membershipRole: membership.role, participant: participant ?? undefined };
  }

  if (!participant) {
    throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
  }
  return { ...room, participant };
}
