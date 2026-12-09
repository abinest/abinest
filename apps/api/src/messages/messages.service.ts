import {
  buildCursorPage,
  type CreateMessageInput,
  ErrorCode,
  type Message,
  type MessageListPage,
  type MessageEmbed,
  type MessageListQuery,
  type UpdateMessageInput,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PluginEmbedsService } from "../plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";
import {
  departureOf,
  loadReadableRoom,
  loadVisibleRoom,
  loadWritableRoom,
  type VisibleRoom,
} from "../rooms/room-access";
import { countUnreadByRoom } from "../rooms/room-unread";
import { messageAuthorSelect } from "../rooms/rooms.mapper";

import { MentionNotifier } from "./mention-notifier";
import { MessageCreateGuards } from "./message-create-guards";
import { MESSAGE_CREATED_EVENT } from "./message-events";
import { MessageFilesService } from "./message-files.service";
import {
  buildMentionRows,
  loadRoomParticipantUserIds,
  type MentionRowInput,
} from "./message-mentions";
import { messageCallSelect, toMessage } from "./messages.mapper";
import { type MessageCreateAuthor, type MessageCreatedEvent } from "./messages.types";

const messageWithAuthor = {
  author: { select: messageAuthorSelect },
  subjectUser: { select: messageAuthorSelect },
  call: { select: messageCallSelect },
  parent: {
    include: {
      author: { select: messageAuthorSelect },
      mentions: { include: { user: { select: messageAuthorSelect } } },
    },
  },
  mentions: {
    include: { user: { select: messageAuthorSelect } },
    orderBy: { createdAt: "asc" },
  },
  attachments: {
    orderBy: { position: "asc" },
    include: { file: true },
  },
} satisfies Prisma.MessageInclude;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
    private readonly mentionNotifier: MentionNotifier,
    private readonly messageFiles: MessageFilesService,
    private readonly events: EventEmitter2,
    private readonly createGuards: MessageCreateGuards,
    private readonly embeds: PluginEmbedsService,
  ) {}

  async list(userId: string, roomId: string, query: MessageListQuery): Promise<MessageListPage> {
    const room = await loadReadableRoom(this.prisma, userId, roomId);
    this.assertRoomSupportsMessages(room);
    const departure = departureOf(room.participant);
    const where: Prisma.MessageWhereInput = {
      roomId: room.id,
      ...(departure ? { sequence: { lte: departure.leftSequence } } : {}),
      ...(room.kind === "ANNOUNCEMENT" ? { parentId: null } : {}),
    };
    const rows = await this.prisma.message.findMany({
      where,
      include: messageWithAuthor,
      orderBy: this.orderBy(query, room.kind === "ANNOUNCEMENT" ? "desc" : "desc", room.kind),
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    const embeds = await this.embedsFor(page.data);
    return {
      data: page.data.map((row) => toMessage(row, room.kind, embeds)),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async create(
    author: MessageCreateAuthor,
    roomId: string,
    input: CreateMessageInput,
  ): Promise<Message> {
    const room = await loadWritableRoom(this.prisma, author.userId, roomId);
    this.assertRoomSupportsMessages(room);
    if ((room.kind === "ANNOUNCEMENT" || room.kind === "CHAT") && room.archivedAt !== null) {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, {
        detail: "Archived rooms do not accept new messages.",
      });
    }
    await this.createGuards.assertCanCreate({ author, room, body: input.body ?? "" });
    if (room.kind === "ANNOUNCEMENT") {
      return this.createAnnouncement(author, room, input);
    }
    return this.createChat(author, room, input);
  }

  async createForPlugin(pluginId: string, roomId: string, body: string): Promise<Message> {
    const install = await this.prisma.pluginInstall.findUnique({
      where: { pluginId },
      select: { personaUserId: true },
    });
    if (!install?.personaUserId) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND, {
        detail: "Plugin persona is not configured.",
      });
    }

    const trimmed = body.trim();
    if (trimmed.length < 1 || trimmed.length > 4000) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Plugin messages require a body.",
      });
    }

    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true, kind: true, archivedAt: true },
    });
    if (!room) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    if (room.kind !== "CHAT" && room.kind !== "GROUP") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Plugins can only send to chat or group rooms.",
      });
    }
    if (room.archivedAt !== null) {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, {
        detail: "Archived rooms do not accept new messages.",
      });
    }

    const author: MessageCreateAuthor = { userId: install.personaUserId, role: "BOT" };
    const authorId = author.userId;
    const committed = await this.prisma.$transaction(async (tx) => {
      await this.embeds.assertBodyEmbeds(tx, room.id, trimmed);
      const mentionRows = await this.mentionRowsForBody(tx, room.id, authorId, trimmed);
      const sequence = await this.allocateSequence(tx, room.id);
      const now = new Date();
      const created = await tx.message.create({
        data: {
          roomId: room.id,
          authorId,
          parentId: null,
          title: "",
          body: trimmed,
          sequence,
          lastActivityAt: now,
        },
      });
      await this.persistMentionRows(tx, created.id, mentionRows);
      const groupParticipantUserIds =
        room.kind === "GROUP" ? await this.participantUserIds(tx, room.id) : null;
      const row = await tx.message.findUniqueOrThrow({
        where: { id: created.id },
        include: messageWithAuthor,
      });
      return { row, mentionRows, groupParticipantUserIds };
    });

    const message = toMessage(committed.row, room.kind, await this.embedsFor([committed.row]));
    if (committed.groupParticipantUserIds) {
      this.realtime.emitDirectoryChanged(committed.groupParticipantUserIds, room.id);
    }
    await this.emitAfterCommit(author, room, message, null, null, committed.mentionRows);
    await this.notifyMentions(message, committed.mentionRows);
    return message;
  }

  async get(userId: string, messageId: string): Promise<Message> {
    const row = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: messageWithAuthor,
    });
    if (!row) {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }
    const room = await loadReadableRoom(this.prisma, userId, row.roomId);
    const departure = departureOf(room.participant);
    if (departure && row.sequence > departure.leftSequence) {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }
    return toMessage(row, room.kind, await this.embedsFor([row]));
  }

  async update(userId: string, messageId: string, input: UpdateMessageInput): Promise<Message> {
    if ("fileIds" in input) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Attachments cannot be changed.",
      });
    }

    const existing = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        mentions: { select: { kind: true, userId: true } },
        attachments: { select: { id: true } },
      },
    });
    if (!existing) {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }

    const room = await loadWritableRoom(this.prisma, userId, existing.roomId);
    if ((room.kind === "ANNOUNCEMENT" || room.kind === "CHAT") && room.archivedAt !== null) {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, {
        detail: "Archived rooms do not accept message edits.",
      });
    }
    if (existing.authorId !== userId || existing.kind === "SYSTEM") {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }

    const next = this.nextContentForUpdate(room, existing, input);
    const storedTitle = existing.title ?? "";
    if (next.title === storedTitle && next.body === existing.body) {
      const row = await this.prisma.message.findUniqueOrThrow({
        where: { id: existing.id },
        include: messageWithAuthor,
      });
      return toMessage(row, room.kind, await this.embedsFor([row]));
    }

    const previousMentionRows: MentionRowInput[] = existing.mentions.map((row) => ({
      kind: row.kind,
      userId: row.userId,
    }));

    const committed = await this.prisma.$transaction(async (tx) => {
      await this.embeds.assertBodyEmbeds(tx, room.id, next.body);
      const mentionRows = await this.mentionRowsForBody(tx, room.id, userId, next.body);
      const now = new Date();
      await tx.message.update({
        where: { id: existing.id },
        data: {
          title: next.title,
          body: next.body,
          editedAt: now,
        },
      });
      await tx.messageMention.deleteMany({ where: { messageId: existing.id } });
      await this.persistMentionRows(tx, existing.id, mentionRows);
      const row = await tx.message.findUniqueOrThrow({
        where: { id: existing.id },
        include: messageWithAuthor,
      });
      return { row, mentionRows };
    });

    const message = toMessage(committed.row, room.kind, await this.embedsFor([committed.row]));
    this.realtime.emitMessageUpdated({
      type: "message.updated",
      roomId: room.id,
      message,
    });
    await this.notifyMentions(message, committed.mentionRows, previousMentionRows);
    return message;
  }

  async listReplies(
    userId: string,
    messageId: string,
    query: MessageListQuery,
  ): Promise<MessageListPage> {
    const parent = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!parent) {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }

    const room = await loadVisibleRoom(this.prisma, userId, parent.roomId);
    if (room.kind !== "ANNOUNCEMENT") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Replies are only available on announcement rooms.",
      });
    }
    if (parent.parentId !== null) {
      throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
    }

    const rows = await this.prisma.message.findMany({
      where: { roomId: room.id, parentId: parent.id },
      include: messageWithAuthor,
      orderBy: this.orderBy(query, "asc", room.kind),
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    const embeds = await this.embedsFor(page.data);
    return {
      data: page.data.map((row) => toMessage(row, room.kind, embeds)),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  private assertRoomSupportsMessages(room: Pick<VisibleRoom, "kind">): void {
    if (room.kind === "PLUGIN") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Messages are not available in plugin rooms.",
      });
    }
  }

  private async createChat(
    author: MessageCreateAuthor,
    room: VisibleRoom,
    input: CreateMessageInput,
  ): Promise<Message> {
    const { userId } = author;
    if (input.title !== undefined) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Chat messages cannot include a title.",
      });
    }
    const fileIds = this.messageFiles.prepareFileIds(input.fileIds);
    const body = input.body ?? "";
    if (body.length === 0 && fileIds.length === 0) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Chat messages require a body.",
      });
    }

    const committed = await this.prisma.$transaction(async (tx) => {
      let parentId: string | null = null;
      if (input.parentId !== undefined) {
        const parent = await tx.message.findFirst({
          where: { id: input.parentId, roomId: room.id },
        });
        if (!parent) {
          throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
        }
        if (parent.kind === "SYSTEM") {
          throw new AppException(ErrorCode.VALIDATION_FAILED, {
            detail: "System messages cannot be quoted.",
          });
        }
        parentId = parent.id;
      }

      await this.messageFiles.assertUnattached(tx, userId, fileIds);
      await this.embeds.assertBodyEmbeds(tx, room.id, body);
      const mentionRows = await this.mentionRowsForBody(tx, room.id, userId, body);
      const sequence = await this.allocateSequence(tx, room.id);
      const now = new Date();
      const created = await tx.message.create({
        data: {
          roomId: room.id,
          authorId: userId,
          parentId,
          title: "",
          body,
          sequence,
          lastActivityAt: now,
        },
      });
      await this.messageFiles.attach(tx, created.id, fileIds);
      await this.persistMentionRows(tx, created.id, mentionRows);

      const directParticipantUserIds =
        room.kind === "PRIVATE" || room.kind === "GROUP"
          ? await this.participantUserIds(tx, room.id)
          : null;
      if (room.kind === "PRIVATE") {
        await tx.roomParticipant.updateMany({
          where: { roomId: room.id },
          data: { hiddenAt: null },
        });
      }

      const row = await tx.message.findUniqueOrThrow({
        where: { id: created.id },
        include: messageWithAuthor,
      });
      return { row, mentionRows, directParticipantUserIds };
    });

    const message = toMessage(committed.row, room.kind, await this.embedsFor([committed.row]));
    if (committed.directParticipantUserIds) {
      this.realtime.emitDirectoryChanged(committed.directParticipantUserIds, room.id);
    }
    await this.emitAfterCommit(author, room, message, null, null, committed.mentionRows);
    await this.notifyMentions(message, committed.mentionRows);
    return message;
  }

  private async createAnnouncement(
    author: MessageCreateAuthor,
    room: VisibleRoom,
    input: CreateMessageInput,
  ): Promise<Message> {
    const { userId } = author;
    if (input.parentId !== undefined) {
      if (input.title !== undefined) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Announcement replies cannot include a title.",
        });
      }
      const fileIds = this.messageFiles.prepareFileIds(input.fileIds);
      const body = input.body ?? "";
      if (body.length === 0 && fileIds.length === 0) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Announcement replies require a body.",
        });
      }

      const committed = await this.prisma.$transaction(async (tx) => {
        const parent = await tx.message.findFirst({
          where: { id: input.parentId, roomId: room.id, parentId: null },
        });
        if (!parent) {
          throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
        }

        await this.messageFiles.assertUnattached(tx, userId, fileIds);
        await this.embeds.assertBodyEmbeds(tx, room.id, body);
        const mentionRows = await this.mentionRowsForBody(tx, room.id, userId, body);
        const sequence = await this.allocateSequence(tx, room.id);
        const now = new Date();
        const created = await tx.message.create({
          data: {
            roomId: room.id,
            authorId: userId,
            parentId: parent.id,
            title: "",
            body,
            sequence,
            lastActivityAt: now,
          },
        });
        await this.messageFiles.attach(tx, created.id, fileIds);
        await this.persistMentionRows(tx, created.id, mentionRows);
        const row = await tx.message.findUniqueOrThrow({
          where: { id: created.id },
          include: messageWithAuthor,
        });
        const root = await tx.message.update({
          where: { id: parent.id },
          data: { lastActivityAt: now },
        });
        return {
          row,
          threadLastActivityAt: root.lastActivityAt,
          threadId: parent.id,
          mentionRows,
        };
      });

      const message = toMessage(committed.row, room.kind, await this.embedsFor([committed.row]));
      await this.emitAfterCommit(
        author,
        room,
        message,
        committed.threadId,
        committed.threadLastActivityAt.toISOString(),
        committed.mentionRows,
      );
      await this.notifyMentions(message, committed.mentionRows);
      return message;
    }

    if (!input.title) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Announcement roots require a title.",
      });
    }

    const fileIds = this.messageFiles.prepareFileIds(input.fileIds);
    const body = input.body ?? "";
    const committed = await this.prisma.$transaction(async (tx) => {
      await this.messageFiles.assertUnattached(tx, userId, fileIds);
      await this.embeds.assertBodyEmbeds(tx, room.id, body);
      const mentionRows = await this.mentionRowsForBody(tx, room.id, userId, body);
      const sequence = await this.allocateSequence(tx, room.id);
      const now = new Date();
      const created = await tx.message.create({
        data: {
          roomId: room.id,
          authorId: userId,
          parentId: null,
          title: input.title!,
          body,
          sequence,
          lastActivityAt: now,
        },
      });
      await this.messageFiles.attach(tx, created.id, fileIds);
      await this.persistMentionRows(tx, created.id, mentionRows);
      const row = await tx.message.findUniqueOrThrow({
        where: { id: created.id },
        include: messageWithAuthor,
      });
      return { row, mentionRows };
    });

    const message = toMessage(committed.row, room.kind, await this.embedsFor([committed.row]));
    await this.emitAfterCommit(author, room, message, null, null, committed.mentionRows);
    await this.notifyMentions(message, committed.mentionRows);
    return message;
  }

  private async participantUserIds(
    tx: Prisma.TransactionClient,
    roomId: string,
  ): Promise<string[]> {
    const rows = await tx.roomParticipant.findMany({
      where: { roomId, leftAt: null },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  /** Cards for these messages and for the parents their quote banners preview, in one query. */
  private embedsFor(
    rows: readonly {
      id: string;
      roomId: string;
      body: string;
      parent?: { id: string; body: string } | null;
    }[],
  ): Promise<Map<string, MessageEmbed[]>> {
    return this.embeds.loadForMessages(
      rows.flatMap((row) => [
        { id: row.id, roomId: row.roomId, body: row.body },
        ...(row.parent ? [{ id: row.parent.id, roomId: row.roomId, body: row.parent.body }] : []),
      ]),
    );
  }

  private async mentionRowsForBody(
    tx: Prisma.TransactionClient,
    roomId: string,
    authorId: string,
    body: string,
  ): Promise<MentionRowInput[]> {
    if (body.length === 0) {
      return [];
    }
    const participantIds = await loadRoomParticipantUserIds(tx, roomId);
    return buildMentionRows(body, participantIds, authorId);
  }

  private async persistMentionRows(
    tx: Prisma.TransactionClient,
    messageId: string,
    mentionRows: MentionRowInput[],
  ): Promise<void> {
    if (mentionRows.length === 0) {
      return;
    }
    await tx.messageMention.createMany({
      data: mentionRows.map((row) => ({
        messageId,
        kind: row.kind,
        userId: row.userId,
      })),
    });
  }

  private nextContentForUpdate(
    room: VisibleRoom,
    existing: {
      parentId: string | null;
      title: string | null;
      body: string;
      attachments?: { id: string }[];
    },
    input: UpdateMessageInput,
  ): { title: string; body: string } {
    const isAnnouncementRoot = room.kind === "ANNOUNCEMENT" && existing.parentId === null;

    if (isAnnouncementRoot) {
      if (input.title === undefined) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Announcement roots require a title.",
        });
      }
      return { title: input.title, body: input.body ?? "" };
    }

    if (input.title !== undefined) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Only announcement roots can include a title.",
      });
    }
    if (!input.body) {
      if ((existing.attachments?.length ?? 0) === 0) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Message body is required.",
        });
      }
      return { title: existing.title ?? "", body: "" };
    }
    return { title: existing.title ?? "", body: input.body };
  }

  private async notifyMentions(
    message: Message,
    mentionRows: MentionRowInput[],
    previousMentionRows?: MentionRowInput[],
  ): Promise<void> {
    if (mentionRows.length === 0) {
      return;
    }
    const authorName = message.author.name?.trim();
    await this.mentionNotifier.messageMentioned({
      messageId: message.id,
      roomId: message.roomId,
      authorId: message.author.id,
      authorLabel: authorName && authorName.length > 0 ? authorName : message.author.email,
      mentionRows,
      ...(previousMentionRows ? { previousMentionRows } : {}),
    });
  }

  private async allocateSequence(tx: Prisma.TransactionClient, roomId: string): Promise<number> {
    const updated = await tx.room.update({
      where: { id: roomId },
      data: { lastMessageSequence: { increment: 1 } },
      select: { lastMessageSequence: true },
    });
    return updated.lastMessageSequence;
  }

  private async emitAfterCommit(
    author: MessageCreateAuthor,
    room: Pick<VisibleRoom, "id" | "kind">,
    message: Message,
    threadId: string | null,
    threadLastActivityAt: string | null,
    mentionRows: MentionRowInput[],
  ): Promise<void> {
    this.realtime.emitMessageCreated({
      type: "message.created",
      roomId: room.id,
      message,
      threadId,
      threadLastActivityAt,
    });

    this.events.emit(MESSAGE_CREATED_EVENT, {
      room,
      message,
      author,
    } satisfies MessageCreatedEvent);

    const recipients = await this.recipientCursors(room);
    const others = recipients.filter((row) => row.userId !== message.author.id);
    if (others.length === 0) {
      return;
    }

    const everyone = mentionRows.some((row) => row.kind === "EVERYONE");
    await Promise.all(
      others.map(async (row) => {
        const unreadByRoom = await countUnreadByRoom(this.prisma, row.userId, [
          { roomId: room.id, lastReadSequence: row.lastReadSequence },
        ]);
        const mentioned =
          everyone ||
          mentionRows.some((mention) => mention.kind === "USER" && mention.userId === row.userId);
        this.realtime.emitToUser(row.userId, {
          type: "room.unread.updated",
          roomId: room.id,
          unreadCount: unreadByRoom.get(room.id) ?? 0,
          lastMessageSequence: message.sequence,
          mentioned,
        });
      }),
    );
  }

  private async recipientCursors(
    room: Pick<VisibleRoom, "id" | "kind">,
  ): Promise<{ userId: string; lastReadSequence: number }[]> {
    if (room.kind === "ANNOUNCEMENT" || room.kind === "CHAT") {
      return this.prisma.roomParticipant.findMany({
        where: { roomId: room.id },
        select: { userId: true, lastReadSequence: true },
      });
    }
    return this.prisma.roomParticipant.findMany({
      where: { roomId: room.id, leftAt: null },
      select: { userId: true, lastReadSequence: true },
    });
  }

  private orderBy(
    query: MessageListQuery,
    fallback: "asc" | "desc",
    kind: VisibleRoom["kind"],
  ): Prisma.MessageOrderByWithRelationInput[] {
    if (query.sort.length > 0) {
      return [...query.sort.map((item) => ({ [item.field]: item.direction })), { id: fallback }];
    }
    if (kind === "ANNOUNCEMENT" && fallback === "desc") {
      return [{ lastActivityAt: "desc" }, { id: "desc" }];
    }
    return [{ createdAt: fallback }, { id: fallback }];
  }
}
