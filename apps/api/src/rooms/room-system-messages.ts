import { type Message, type MessageSystemEvent } from "@abinest/contracts";

import { type Prisma } from "../generated/prisma/client";
import { toMessage } from "../messages/messages.mapper";

import { messageAuthorSelect } from "./rooms.mapper";

const systemMessageInclude = {
  author: { select: messageAuthorSelect },
  subjectUser: { select: messageAuthorSelect },
} satisfies Prisma.MessageInclude;

export interface SystemMessageInput {
  roomId: string;
  authorId: string;
  event: MessageSystemEvent;
  subjectUserId?: string | null;
  body?: string;
}

/** Must run inside the transaction that performs the change the message describes. */
export async function writeSystemMessage(
  tx: Prisma.TransactionClient,
  input: SystemMessageInput,
): Promise<Message> {
  const { lastMessageSequence } = await tx.room.update({
    where: { id: input.roomId },
    data: { lastMessageSequence: { increment: 1 } },
    select: { lastMessageSequence: true },
  });
  const now = new Date();
  const row = await tx.message.create({
    data: {
      roomId: input.roomId,
      authorId: input.authorId,
      kind: "SYSTEM",
      systemEvent: input.event,
      subjectUserId: input.subjectUserId ?? null,
      title: null,
      body: input.body ?? "",
      sequence: lastMessageSequence,
      lastActivityAt: now,
      createdAt: now,
    },
    include: systemMessageInclude,
  });
  return toMessage(row, "GROUP");
}
