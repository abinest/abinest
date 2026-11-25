import { notificationJobSchema } from "@abinest/contracts";
import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { type Job } from "bullmq";

import { NotificationDeliveryStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

import { ChannelRegistry } from "./channels/channel.registry";
import { NOTIFICATIONS_QUEUE } from "./notification.constants";

/**
 * BullMQ worker: validates the job payload, runs the matching channel adapter,
 * and updates delivery status. Disabled / unknown channels fail the delivery
 * without throwing (no retry). Adapter errors mark FAILED and rethrow for retry.
 */
@Injectable()
@Processor(NOTIFICATIONS_QUEUE)
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ChannelRegistry,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    const payload = notificationJobSchema.parse(job.data);
    const notification = await this.prisma.notification.findUnique({
      where: { id: payload.notificationId },
    });

    if (!notification) {
      this.logger.warn(`Notification ${payload.notificationId} missing; dropping job`);
      return;
    }

    const delivery = await this.prisma.notificationDelivery.findUnique({
      where: { id: payload.deliveryId },
    });

    if (!delivery) {
      this.logger.warn(`Delivery ${payload.deliveryId} missing; dropping job`);
      return;
    }

    if (delivery.status === NotificationDeliveryStatus.SENT) {
      return;
    }

    const adapter = this.registry.get(payload.channel);
    if (!adapter) {
      await this.markFailed(payload.deliveryId, "Unknown notification channel");
      this.logger.warn(`Unknown channel "${payload.channel}" for delivery ${payload.deliveryId}`);
      return;
    }

    if (!adapter.isEnabled()) {
      await this.markFailed(payload.deliveryId, "Channel disabled");
      this.logger.log(
        `Skipping disabled channel "${payload.channel}" for delivery ${payload.deliveryId}`,
      );
      return;
    }

    try {
      await adapter.send({
        notificationId: notification.id,
        deliveryId: delivery.id,
        userId: notification.userId,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        data: (notification.data as Record<string, unknown> | null) ?? null,
      });

      await this.prisma.notificationDelivery.update({
        where: { id: payload.deliveryId },
        data: {
          status: NotificationDeliveryStatus.SENT,
          sentAt: new Date(),
          error: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Channel delivery failed";
      await this.markFailed(payload.deliveryId, message);
      throw error;
    }
  }

  private async markFailed(deliveryId: string, error: string): Promise<void> {
    await this.prisma.notificationDelivery.update({
      where: { id: deliveryId },
      data: {
        status: NotificationDeliveryStatus.FAILED,
        error: error.slice(0, 500),
      },
    });
  }
}
