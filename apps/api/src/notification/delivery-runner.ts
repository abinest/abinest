import { type NotificationJob } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { NotificationDeliveryStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

import { ChannelRegistry } from "./channels/channel.registry";

const MAX_ERROR_LENGTH = 500;

/**
 * Runs one delivery and records its outcome. Shared by the BullMQ worker and the in-process
 * path, so both mean the same thing by "delivered". Disabled and unknown channels fail the
 * delivery without throwing (nothing to retry). Adapter errors mark FAILED and rethrow, which
 * lets the queue retry.
 */
@Injectable()
export class DeliveryRunner {
  private readonly logger = new Logger(DeliveryRunner.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ChannelRegistry,
  ) {}

  async run(job: NotificationJob): Promise<void> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: job.notificationId },
    });

    if (!notification) {
      this.logger.warn(`Notification ${job.notificationId} missing; dropping delivery`);
      return;
    }

    const delivery = await this.prisma.notificationDelivery.findUnique({
      where: { id: job.deliveryId },
    });

    if (!delivery) {
      this.logger.warn(`Delivery ${job.deliveryId} missing; dropping delivery`);
      return;
    }

    if (delivery.status === NotificationDeliveryStatus.SENT) {
      return;
    }

    const adapter = this.registry.get(job.channel);
    if (!adapter) {
      await this.markFailed(job.deliveryId, "Unknown notification channel");
      this.logger.warn(`Unknown channel "${job.channel}" for delivery ${job.deliveryId}`);
      return;
    }

    if (!adapter.isEnabled()) {
      await this.markFailed(job.deliveryId, "Channel disabled");
      this.logger.log(`Skipping disabled channel "${job.channel}" for delivery ${job.deliveryId}`);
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
        where: { id: job.deliveryId },
        data: {
          status: NotificationDeliveryStatus.SENT,
          sentAt: new Date(),
          error: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Channel delivery failed";
      await this.markFailed(job.deliveryId, message);
      throw error;
    }
  }

  private async markFailed(deliveryId: string, error: string): Promise<void> {
    await this.prisma.notificationDelivery.update({
      where: { id: deliveryId },
      data: {
        status: NotificationDeliveryStatus.FAILED,
        error: error.slice(0, MAX_ERROR_LENGTH),
      },
    });
  }
}
