import {
  buildCursorPage,
  type CreateMessageInput,
  ErrorCode,
  type Message,
  type MessageListPage,
  type MessageListQuery,
} from "@app/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom, type VisibleRoom } from "../rooms/room-access";
import { messageAuthorSelect } from "../rooms/rooms.mapper";

import { toMessage } from "./messages.mapper";

const messageWithAuthor = {
  author: { select: messageAuthorSelect },
} satisfies Prisma.MessageInclude;

@Injectable()
export class MessagesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, roomId: string, query: MessageListQuery): Promise<MessageListPage> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    const where: Prisma.MessageWhereInput = {
      roomId: room.id,
      ...(room.kind === "ANNOUNCEMENT" ? { parentId: null } : {}),
    };
    const rows = await this.prisma.message.findMany({
      where,
      include: messageWithAuthor,
      orderBy: this.orderBy(query, "desc"),
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    return {
      data: page.data.map(toMessage),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async create(userId: string, roomId: string, input: CreateMessageInput): Promise<Message> {
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    if (room.kind === "ANNOUNCEMENT") {
      return this.createAnnouncement(userId, room, input);
    }
    return this.createChat(userId, room, input);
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
      orderBy: this.orderBy(query, "asc"),
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    });
    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    return {
      data: page.data.map(toMessage),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  private async createChat(
    userId: string,
    room: VisibleRoom,
    input: CreateMessageInput,
  ): Promise<Message> {
    if (input.title !== undefined) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Chat messages cannot include a title.",
      });
    }
    if (input.parentId !== undefined) {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Chat messages cannot include a parent.",
      });
    }
    if (!input.body) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Chat messages require a body.",
      });
    }

    const row = await this.prisma.message.create({
      data: {
        roomId: room.id,
        authorId: userId,
        parentId: null,
        title: "",
        body: input.body,
      },
      include: messageWithAuthor,
    });
    return toMessage(row);
  }

  private async createAnnouncement(
    userId: string,
    room: VisibleRoom,
    input: CreateMessageInput,
  ): Promise<Message> {
    if (input.parentId !== undefined) {
      if (input.title !== undefined) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Announcement replies cannot include a title.",
        });
      }
      if (!input.body) {
        throw new AppException(ErrorCode.VALIDATION_FAILED, {
          detail: "Announcement replies require a body.",
        });
      }

      const parent = await this.prisma.message.findFirst({
        where: { id: input.parentId, roomId: room.id, parentId: null },
      });
      if (!parent) {
        throw new AppException(ErrorCode.MESSAGE_NOT_FOUND, { detail: "Message not found." });
      }

      const row = await this.prisma.message.create({
        data: {
          roomId: room.id,
          authorId: userId,
          parentId: parent.id,
          title: "",
          body: input.body,
        },
        include: messageWithAuthor,
      });
      return toMessage(row);
    }

    if (!input.title) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Announcement roots require a title.",
      });
    }

    const row = await this.prisma.message.create({
      data: {
        roomId: room.id,
        authorId: userId,
        parentId: null,
        title: input.title,
        body: input.body ?? "",
      },
      include: messageWithAuthor,
    });
    return toMessage(row);
  }

  private orderBy(
    query: MessageListQuery,
    fallback: "asc" | "desc",
  ): Prisma.MessageOrderByWithRelationInput[] {
    if (query.sort.length > 0) {
      return query.sort.map((item) => ({ [item.field]: item.direction }));
    }
    return [{ createdAt: fallback }];
  }
}
