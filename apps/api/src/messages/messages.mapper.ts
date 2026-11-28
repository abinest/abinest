import {
  type CallOutcome,
  type File as FileMetadata,
  type Message,
  type MessageAuthor,
  type MessageCall,
  type MessageEmbed,
  type MessageMentionView,
  type MessageKind,
  type MessageReplyTo,
  type MessageSystemEvent,
  messagePreview,
  type RoomKind,
} from "@abinest/contracts";

import { embedKindMap } from "../plugin-embeds/plugin-embeds.service";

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
  mentions?: MentionRow[];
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

export const messageCallSelect = {
  id: true,
  outcome: true,
  callerId: true,
  answeredAt: true,
  endedAt: true,
} as const;

interface CallRow {
  id: string;
  outcome: CallOutcome | null;
  callerId: string;
  answeredAt: Date | null;
  endedAt: Date | null;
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

function mentionLabels(rows: MentionRow[] | undefined): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const row of rows ?? []) {
    if (row.kind === "USER" && row.user) {
      labels[row.user.id] = mentionLabel(row.user);
    }
  }
  return labels;
}

function toReplyTo(
  parent: ParentRow | null | undefined,
  roomKind: RoomKind,
  embeds: readonly MessageEmbed[],
): MessageReplyTo | null {
  if (roomKind === "ANNOUNCEMENT" || !parent) {
    return null;
  }
  return {
    id: parent.id,
    author: toAuthor(parent.author),
    bodyPreview: messagePreview(
      parent.body,
      mentionLabels(parent.mentions),
      undefined,
      embedKindMap(embeds),
    ),
  };
}

function toCall(row: CallRow | null | undefined): MessageCall | null {
  // A CALL message is written when its call ends, so both are set; the columns are nullable for live calls.
  if (!row?.outcome || !row.endedAt) {
    return null;
  }
  return {
    id: row.id,
    outcome: row.outcome,
    callerId: row.callerId,
    answeredAt: row.answeredAt ? row.answeredAt.toISOString() : null,
    endedAt: row.endedAt.toISOString(),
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
    kind: MessageKind;
    systemEvent: MessageSystemEvent | null;
    author: MessageAuthor;
    subjectUser?: MessageAuthor | ParentAuthorRow | null;
    call?: CallRow | null;
    mentions?: MentionRow[];
    parent?: ParentRow | null;
    attachments?: AttachmentRow[];
  },
  roomKind: RoomKind,
  embeds: ReadonlyMap<string, MessageEmbed[]> = new Map(),
): Message {
  return {
    id: row.id,
    roomId: row.roomId,
    parentId: row.parentId,
    title: row.title ?? "",
    body: row.body,
    sequence: row.sequence,
    lastActivityAt: row.lastActivityAt.toISOString(),
    kind: row.kind,
    systemEvent: row.systemEvent,
    author: toAuthor(row.author),
    subject: row.subjectUser ? toAuthor(row.subjectUser) : null,
    call: toCall(row.call),
    mentions: toMessageMentions(row.mentions),
    replyTo: toReplyTo(row.parent, roomKind, row.parent ? (embeds.get(row.parent.id) ?? []) : []),
    attachments: toAttachments(row.attachments),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    embeds: embeds.get(row.id) ?? [],
  };
}
