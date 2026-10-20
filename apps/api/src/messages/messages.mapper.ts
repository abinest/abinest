import { type Message, type MessageAuthor } from "@app/contracts";

export function toMessage(row: {
  id: string;
  roomId: string;
  parentId: string | null;
  title: string | null;
  body: string;
  sequence: number;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
  author: MessageAuthor;
}): Message {
  return {
    id: row.id,
    roomId: row.roomId,
    parentId: row.parentId,
    title: row.title ?? "",
    body: row.body,
    sequence: row.sequence,
    lastActivityAt: row.lastActivityAt.toISOString(),
    author: { id: row.author.id, email: row.author.email, name: row.author.name },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
