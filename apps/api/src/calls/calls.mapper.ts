import { callRoomKindSchema, type CallView } from "@abinest/contracts";

import { type Prisma } from "../generated/prisma/client";
import { messageAuthorSelect } from "../rooms/rooms.mapper";

export const callViewInclude = {
  room: { select: { kind: true } },
  participants: { include: { user: { select: messageAuthorSelect } } },
} satisfies Prisma.CallInclude;

export type CallViewRow = Prisma.CallGetPayload<{ include: typeof callViewInclude }>;

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export function toCallView(row: CallViewRow): CallView {
  const participants = [...row.participants].sort((left, right) => {
    if (left.userId === row.callerId || right.userId === row.callerId) {
      return left.userId === row.callerId ? -1 : 1;
    }
    return left.userId.localeCompare(right.userId);
  });
  return {
    id: row.id,
    roomId: row.roomId,
    roomKind: callRoomKindSchema.parse(row.room.kind),
    status: row.status,
    outcome: row.outcome,
    callerId: row.callerId,
    ringExpiresAt: row.ringExpiresAt.toISOString(),
    answeredAt: iso(row.answeredAt),
    endedAt: iso(row.endedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    // Fields are listed one by one so a wider user query can never leak presence into a view.
    participants: participants.map(({ user, state, joinedAt, leftAt }) => ({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUpdatedAt: iso(user.avatarUpdatedAt),
      },
      state,
      joinedAt: iso(joinedAt),
      leftAt: iso(leftAt),
    })),
  };
}
