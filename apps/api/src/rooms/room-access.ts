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
  role: "OWNER" | "MEMBER";
  lastReadAt: Date | null;
  lastReadSequence: number;
  hiddenAt: Date | null;
  mutedAt: Date | null;
}

export type VisibleRoom = Prisma.RoomGetPayload<{ include: typeof visibleRoomInclude }> & {
  membershipRole?: "ADMIN" | "MEMBER";
  participant?: VisibleRoomParticipant;
};

type Db = Prisma.TransactionClient | PrismaService;

export async function loadVisibleRoom(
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
            role: participant.role,
            lastReadAt: participant.lastReadAt,
            lastReadSequence: participant.lastReadSequence,
            hiddenAt: participant.hiddenAt,
            mutedAt: participant.mutedAt,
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
      role: participant.role,
      lastReadAt: participant.lastReadAt,
      lastReadSequence: participant.lastReadSequence,
      hiddenAt: participant.hiddenAt,
      mutedAt: participant.mutedAt,
    },
  };
}
