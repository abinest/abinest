import { ErrorCode, parseMessageMentions } from "@abinest/contracts";

import { AppException } from "../common/errors/app.exception";
import { type MessageMentionKind, type Prisma } from "../generated/prisma/client";

export interface MentionRowInput {
  kind: MessageMentionKind;
  userId: string | null;
}

/**
 * Parse body mentions and validate against room participants.
 * Returns rows ready for `messageMention.createMany` (duplicates collapsed).
 */
export function buildMentionRows(
  body: string,
  participantUserIds: ReadonlySet<string>,
  authorId: string,
): MentionRowInput[] {
  const parsed = parseMessageMentions(body);
  const rows: MentionRowInput[] = [];

  for (const userId of parsed.userIds) {
    if (userId === authorId || !participantUserIds.has(userId)) {
      throw new AppException(ErrorCode.MENTION_INVALID, {
        detail: "Mention target must be another participant of this room.",
      });
    }
    rows.push({ kind: "USER", userId });
  }

  if (parsed.hasEveryone) {
    rows.push({ kind: "EVERYONE", userId: null });
  }

  return rows;
}

export async function loadRoomParticipantUserIds(
  tx: Prisma.TransactionClient,
  roomId: string,
): Promise<Set<string>> {
  const rows = await tx.roomParticipant.findMany({
    where: { roomId, leftAt: null },
    select: { userId: true },
  });
  return new Set(rows.map((row) => row.userId));
}
