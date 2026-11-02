import { type Message, type MessageAuthor, type MessageMentionView } from "@app/contracts";

interface MentionUserRow {
  id: string;
  email: string;
  name: string | null;
}

interface MentionRow {
  kind: "USER" | "EVERYONE";
  userId: string | null;
  user: MentionUserRow | null;
}

export function mentionLabel(user: { email: string; name: string | null }): string {
  const name = user.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return user.email;
}

export function toMessageMentions(rows: MentionRow[] | undefined): MessageMentionView[] {
  if (!rows || rows.length === 0) {
    return [];
  }
  const views: MessageMentionView[] = [];
  for (const row of rows) {
    if (row.kind !== "USER" || !row.userId || !row.user) {
      continue;
    }
    views.push({
      userId: row.userId,
      label: mentionLabel(row.user),
    });
  }
  return views;
}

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
  editedAt: Date | null;
  author: MessageAuthor;
  mentions?: MentionRow[];
}): Message {
  return {
    id: row.id,
    roomId: row.roomId,
    parentId: row.parentId,
    title: row.title ?? "",
    body: row.body,
    sequence: row.sequence,
    lastActivityAt: row.lastActivityAt.toISOString(),
    author: {
      id: row.author.id,
      email: row.author.email,
      name: row.author.name,
      avatarUpdatedAt:
        row.author.avatarUpdatedAt instanceof Date
          ? row.author.avatarUpdatedAt.toISOString()
          : row.author.avatarUpdatedAt,
    },
    mentions: toMessageMentions(row.mentions),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
  };
}
