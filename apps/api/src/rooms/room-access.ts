import { ErrorCode } from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";
import { type Prisma, type RoomKind } from "../generated/prisma/client";
import { type PrismaService } from "../prisma/prisma.service";

export const WORKSPACE_ROOM_KINDS: RoomKind[] = ["ANNOUNCEMENT", "CHAT"];
export const PARTICIPANT_ROOM_KINDS: RoomKind[] = ["PRIVATE", "GROUP"];

export const PRIVATE_ROOM_NAME = "private";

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

  if (room.kind === "ANNOUNCEMENT" || room.kind === "CHAT") {
    if (!room.workspace) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    const membership = await db.membership.findUnique({
      where: { projectId_userId: { projectId: room.workspace.projectId, userId } },
    });
    if (!membership) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    const participant = await db.roomParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    return {
      ...room,
      membershipRole: membership.role,
      participant: participant
        ? {
            id: participant.id,
            lastReadAt: participant.lastReadAt,
            lastReadSequence: participant.lastReadSequence,
            hiddenAt: participant.hiddenAt,
            mutedAt: participant.mutedAt,
            leftAt: participant.leftAt,
            leftSequence: participant.leftSequence,
            nameAtLeave: participant.nameAtLeave,
          }
        : undefined,
    };
  }

  const participant = await db.roomParticipant.findUnique({
    where: { roomId_userId: { roomId, userId } },
  });
  if (!participant) {
    throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
  }
  return {
    ...room,
    participant: {
      id: participant.id,
      lastReadAt: participant.lastReadAt,
      lastReadSequence: participant.lastReadSequence,
      hiddenAt: participant.hiddenAt,
      mutedAt: participant.mutedAt,
      leftAt: participant.leftAt,
      leftSequence: participant.leftSequence,
      nameAtLeave: participant.nameAtLeave,
    },
  };
}
