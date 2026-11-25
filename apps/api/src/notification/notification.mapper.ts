import {
  NotificationChannel as ContractChannel,
  type Notification as NotificationDto,
  type NotificationChannel,
} from "@abinest/contracts";

import {
  NotificationChannel as PrismaChannel,
  type Notification as PrismaNotification,
  type NotificationChannel as PrismaChannelValue,
} from "../generated/prisma/client";

/** Maps contract channel names (`in_app`) to Prisma enum values (`IN_APP`). */
const TO_PRISMA: Record<NotificationChannel, PrismaChannelValue> = {
  [ContractChannel.in_app]: PrismaChannel.IN_APP,
  [ContractChannel.email]: PrismaChannel.EMAIL,
  [ContractChannel.sms]: PrismaChannel.SMS,
};

/** Maps Prisma enum values back to contract channel names. */
const TO_CONTRACT: Record<PrismaChannelValue, NotificationChannel> = {
  [PrismaChannel.IN_APP]: ContractChannel.in_app,
  [PrismaChannel.EMAIL]: ContractChannel.email,
  [PrismaChannel.SMS]: ContractChannel.sms,
};

export function toPrismaChannel(channel: NotificationChannel): PrismaChannelValue {
  return TO_PRISMA[channel];
}

export function toContractChannel(channel: PrismaChannelValue): NotificationChannel {
  return TO_CONTRACT[channel];
}

/** Serializes a Prisma notification row into the shared API contract shape. */
export function toNotificationDto(row: PrismaNotification): NotificationDto {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    data: (row.data as Record<string, unknown> | null) ?? null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}
