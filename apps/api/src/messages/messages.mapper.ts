import {
  type File as FileMetadata,
  type Message,
  type MessageAuthor,
  type MessageMentionView,
  type MessageReplyTo,
  type RoomKind,
} from "@abinest/contracts";

interface MentionUserRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | string | null;
}

interface MentionRow {
  kind: "USER" | "EVERYONE";
  userId: string | null;
  user: MentionUserRow | null;
}

interface ParentAuthorRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | string | null;
}

interface ParentRow {
  id: string;
  body: string;
  author: ParentAuthorRow;
}

interface AttachmentFileRow {
  id: string;
  originalName: string;
  mimeType: string;
  byteSize: number;
  createdAt: Date;
}

interface AttachmentRow {
  position: number;
  file: AttachmentFileRow;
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
      email: row.user.email,
      name: row.user.name,
      avatarUpdatedAt:
        row.user.avatarUpdatedAt instanceof Date
          ? row.user.avatarUpdatedAt.toISOString()
          : row.user.avatarUpdatedAt,
    });
  }
  return views;
}

/** First line of a stored body for quote previews; max 80 chars with ellipsis. */
export function bodyPreview(value: string): string {
  const line = value.trim().split(/\r?\n/, 1)[0] ?? "";
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}

function toAuthor(author: MessageAuthor | ParentAuthorRow): MessageAuthor {
  return {
    id: author.id,
    email: author.email,
    name: author.name,
    avatarUpdatedAt:
      author.avatarUpdatedAt instanceof Date
        ? author.avatarUpdatedAt.toISOString()
        : author.avatarUpdatedAt,
  };
}

function toAttachments(rows: AttachmentRow[] | undefined): FileMetadata[] {
  const ordered = [...(rows ?? [])].sort((left, right) => left.position - right.position);
  return ordered.map((row) => ({
    id: row.file.id,
    originalName: row.file.originalName,
    mimeType: row.file.mimeType,
    byteSize: row.file.byteSize,
    createdAt: row.file.createdAt.toISOString(),
  }));
}

function toReplyTo(
  parent: ParentRow | null | undefined,
  roomKind: RoomKind,
): MessageReplyTo | null {
  if (roomKind === "ANNOUNCEMENT" || !parent) {
    return null;
  }
  return {
    id: parent.id,
    author: toAuthor(parent.author),
    bodyPreview: bodyPreview(parent.body),
  };
}

export function toMessage(
  row: {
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
    parent?: ParentRow | null;
    attachments?: AttachmentRow[];
  },
  roomKind: RoomKind,
): Message {
  return {
    id: row.id,
    roomId: row.roomId,
    parentId: row.parentId,
    title: row.title ?? "",
    body: row.body,
    sequence: row.sequence,
    lastActivityAt: row.lastActivityAt.toISOString(),
    author: toAuthor(row.author),
    mentions: toMessageMentions(row.mentions),
    replyTo: toReplyTo(row.parent, roomKind),
    attachments: toAttachments(row.attachments),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
  };
}
