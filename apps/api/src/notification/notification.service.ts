import {
  buildCursorPage,
  ErrorCode,
  type Notification as NotificationDto,
  type NotificationListPage,
  type NotificationListQuery,
  type NotifyInput,
  notifyInputSchema,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";

import { ChannelRegistry } from "./channels/channel.registry";
import { NotificationDispatcher } from "./notification.dispatcher";
import { toContractChannel, toNotificationDto, toPrismaChannel } from "./notification.mapper";

@Injectable()
export class NotificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ChannelRegistry,
    private readonly dispatcher: NotificationDispatcher,
    private readonly realtime: RealtimePublisher,
  ) {}

  /**
   * Persists a notification + per-channel deliveries, then dispatches them. Other feature
   * modules should call this (not the dispatcher). Callers do not choose channels.
   */
  async notify(input: NotifyInput): Promise<NotificationDto> {
    const data = notifyInputSchema.parse(input);

    const notification = await this.prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body,
        data: (data.data as Prisma.InputJsonValue | undefined) ?? undefined,
        deliveries: {
          create: this.registry
            .enabledChannels()
            .map((channel) => ({ channel: toPrismaChannel(channel) })),
        },
      },
      include: { deliveries: true },
    });

    // Before dispatch, which can throw on a queue failure although the row is already listed.
    this.realtime.emitToUser(notification.userId, {
      type: "notification.created",
      notificationType: notification.type,
    });

    await this.dispatcher.dispatch(
      notification.deliveries.map((delivery) => ({
        notificationId: notification.id,
        deliveryId: delivery.id,
        channel: toContractChannel(delivery.channel),
      })),
    );

    return toNotificationDto(notification);
  }

  async listForUser(userId: string, query: NotificationListQuery): Promise<NotificationListPage> {
    const filter = query.filter;
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(filter?.unread === true
        ? { readAt: null }
        : filter?.unread === false
          ? { readAt: { not: null } }
          : {}),
      ...(filter?.type !== undefined
        ? { type: filter.type }
        : filter?.excludeType !== undefined
          ? { type: { not: filter.excludeType } }
          : {}),
    };

    const orderBy: Prisma.NotificationOrderByWithRelationInput[] =
      query.sort.length > 0
        ? query.sort.map((item) => ({ [item.field]: item.direction }))
        : [{ createdAt: "desc" }];

    const rows = await this.prisma.notification.findMany({
      where,
      orderBy,
      take: query.limit + 1,
      ...(query.cursor
        ? {
            cursor: { id: query.cursor },
            skip: 1,
          }
        : {}),
    });

    const page = buildCursorPage(rows, query.limit, (row) => row.id);
    return {
      data: page.data.map(toNotificationDto),
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    };
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationDto> {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });

    if (!existing) {
      throw new AppException(ErrorCode.NOTIFICATION_NOT_FOUND);
    }

    if (existing.readAt) {
      return toNotificationDto(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });

    this.realtime.emitToUser(userId, {
      type: "notification.read",
      notificationType: updated.type,
    });

    return toNotificationDto(updated);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });

    if (result.count > 0) {
      this.realtime.emitToUser(userId, { type: "notification.read" });
    }

    return { updated: result.count };
  }
}
