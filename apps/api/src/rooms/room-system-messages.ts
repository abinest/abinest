import { type Message, type RoomKind } from "@abinest/contracts";

import { type MessageSystemEvent, type Prisma } from "../generated/prisma/client";
import { messageCallSelect, toMessage } from "../messages/messages.mapper";
import { type PrismaService } from "../prisma/prisma.service";
import { type RealtimePublisher } from "../realtime/realtime.publisher";

import { countUnreadByRoom } from "./room-unread";
import { messageAuthorSelect } from "./rooms.mapper";

const systemMessageInclude = {
  author: { select: messageAuthorSelect },
  subjectUser: { select: messageAuthorSelect },
  call: { select: messageCallSelect },
} satisfies Prisma.MessageInclude;

export interface SystemMessageInput {
  roomId: string;
  roomKind: RoomKind;
  authorId: string;
  event: MessageSystemEvent;
  subjectUserId?: string | null;
  callId?: string | null;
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
      callId: input.callId ?? null,
      title: null,
      body: input.body ?? "",
      sequence: lastMessageSequence,
      lastActivityAt: now,
      createdAt: now,
    },
    include: systemMessageInclude,
  });
  return toMessage(row, input.roomKind);
}

/** Must run after the transaction that wrote the message has committed. */
export async function publishSystemMessage(
  prisma: PrismaService,
  realtime: RealtimePublisher,
  message: Message,
): Promise<void> {
  const { roomId } = message;
  realtime.emitMessageCreated({
    type: "message.created",
    roomId,
    message,
    threadId: null,
    threadLastActivityAt: null,
  });
  const recipients = await prisma.roomParticipant.findMany({
    where: { roomId, userId: { not: message.author.id }, leftAt: null },
    select: { userId: true, lastReadSequence: true },
  });
  await Promise.all(
    recipients.map(async (row) => {
      const unreadByRoom = await countUnreadByRoom(prisma, row.userId, [
        { roomId, lastReadSequence: row.lastReadSequence },
      ]);
      realtime.emitToUser(row.userId, {
        type: "room.unread.updated",
        roomId,
        unreadCount: unreadByRoom.get(roomId) ?? 0,
        lastMessageSequence: message.sequence,
        mentioned: false,
      });
    }),
  );
}
