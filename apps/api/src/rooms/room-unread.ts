import { type Prisma } from "../generated/prisma/client";

/** Counts unread messages per room for one caller from lastReadSequence. */
export async function countUnreadByRoom(
  db: {
    message: {
      groupBy: (args: {
        by: ["roomId"];
        where: Prisma.MessageWhereInput;
        _count: { _all: true };
      }) => Promise<{ roomId: string; _count: { _all: number } }[]>;
    };
  },
  userId: string,
  rooms: { roomId: string; lastReadSequence: number }[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (rooms.length === 0) {
    return counts;
  }

  const orFilters = rooms.map((room) => ({
    roomId: room.roomId,
    sequence: { gt: room.lastReadSequence },
  }));

  const rows = await db.message.groupBy({
    by: ["roomId"],
    where: {
      authorId: { not: userId },
      OR: orFilters,
    },
    _count: { _all: true },
  });

  for (const room of rooms) {
    counts.set(room.roomId, 0);
  }
  for (const row of rows) {
    counts.set(row.roomId, row._count._all);
  }
  return counts;
}

export async function createWorkspaceRoomParticipants(
  tx: Prisma.TransactionClient,
  roomId: string,
  projectId: string,
  lastReadSequence: number,
): Promise<void> {
  const members = await tx.membership.findMany({
    where: { projectId },
    select: { userId: true },
  });
  if (members.length === 0) {
    return;
  }
  await tx.roomParticipant.createMany({
    data: members.map((member) => ({
      roomId,
      userId: member.userId,
      role: "MEMBER" as const,
      lastReadSequence,
    })),
    skipDuplicates: true,
  });
}

export async function createWorkspaceParticipantsForMember(
  tx: Prisma.TransactionClient,
  userId: string,
  projectId: string,
): Promise<void> {
  const rooms = await tx.room.findMany({
    where: {
      workspace: { projectId },
      kind: { in: ["ANNOUNCEMENT", "CHAT"] },
    },
    select: { id: true, lastMessageSequence: true },
  });
  if (rooms.length === 0) {
    return;
  }
  await tx.roomParticipant.createMany({
    data: rooms.map((room) => ({
      roomId: room.id,
      userId,
      role: "MEMBER" as const,
      lastReadSequence: room.lastMessageSequence,
    })),
    skipDuplicates: true,
  });
}
