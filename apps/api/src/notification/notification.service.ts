import {
  buildCursorPage,
  ErrorCode,
  type Notification as NotificationDto,
  type NotificationJob,
  type NotificationListPage,
  type NotificationListQuery,
  type NotifyInput,
  notifyInputSchema,
} from "@abinest/contracts";
import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger, Optional } from "@nestjs/common";
import { type Queue } from "bullmq";

import { AppException } from "../common/errors/app.exception";
import { AppConfigService } from "../config/app-config.service";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

import {
  NOTIFICATION_JOB_ATTEMPTS,
  NOTIFICATION_JOB_BACKOFF_MS,
  NOTIFICATIONS_QUEUE,
} from "./notification.constants";
import { toContractChannel, toNotificationDto, toPrismaChannel } from "./notification.mapper";

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Optional() @InjectQueue(NOTIFICATIONS_QUEUE) private readonly queue?: Queue,
  ) {
    if (!config.notificationEnabled) {
      this.logger.log("Notifications are disabled");
    }
  }

  /**
   * Persists a notification + per-channel deliveries, then enqueues one BullMQ
   * job per delivery. Other feature modules should call this (not the queue).
   * Returns null when notifications are disabled.
   */
  async notify(input: NotifyInput): Promise<NotificationDto | null> {
    if (this.disabled()) {
      this.logger.warn("Notifications are disabled; skipping notification");
      return null;
    }

    const data = notifyInputSchema.parse(input);

    const notification = await this.prisma.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        body: data.body,
        data: (data.data as Prisma.InputJsonValue | undefined) ?? undefined,
        deliveries: {
          create: data.channels.map((channel) => ({
            channel: toPrismaChannel(channel),
          })),
        },
      },
      include: { deliveries: true },
    });

    try {
      await Promise.all(
        notification.deliveries.map(async (delivery) => {
          const channel = toContractChannel(delivery.channel);
          const job: NotificationJob = {
            notificationId: notification.id,
            deliveryId: delivery.id,
            channel,
          };

          await this.requireQueue().add(`deliver:${channel}`, job, {
            attempts: NOTIFICATION_JOB_ATTEMPTS,
            backoff: { type: "exponential", delay: NOTIFICATION_JOB_BACKOFF_MS },
            removeOnComplete: true,
            removeOnFail: false,
          });
        }),
      );
    } catch (error) {
      this.logger.error(
        `Failed to enqueue notification jobs for ${notification.id}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED, {
        detail: "Failed to enqueue notification delivery",
        cause: error,
      });
    }

    return toNotificationDto(notification);
  }

  async listForUser(userId: string, query: NotificationListQuery): Promise<NotificationListPage> {
    if (this.disabled()) {
      return { data: [], nextCursor: null, hasMore: false };
    }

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
    if (this.disabled()) {
      throw new AppException(ErrorCode.NOTIFICATION_NOT_FOUND);
    }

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

    return toNotificationDto(updated);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    if (this.disabled()) {
      return { updated: 0 };
    }

    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });

    return { updated: result.count };
  }

  private disabled(): boolean {
    return !this.config.notificationEnabled;
  }

  private requireQueue(): Queue {
    if (!this.queue) {
      throw new AppException(ErrorCode.NOTIFICATION_QUEUE_FAILED, {
        detail: "Notification queue is not available",
      });
    }
    return this.queue;
  }
}
