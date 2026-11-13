import {
  ErrorCode,
  MESSAGE_MENTIONED_NOTIFICATION_TYPE,
  type MessageMentionKind,
  NotificationChannel,
} from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { NotificationService } from "../notification/notification.service";
import { PrismaService } from "../prisma/prisma.service";

import { type MentionRowInput } from "./message-mentions";

export interface MessageMentionedNotice {
  messageId: string;
  roomId: string;
  authorId: string;
  authorLabel: string;
  mentionRows: MentionRowInput[];
  /** When set (message edit), only targets not already covered by these rows are notified. */
  previousMentionRows?: MentionRowInput[];
}

interface NotifyTarget {
  userId: string;
  mentionKind: MessageMentionKind;
}

/** Fan-out in-app notifications for message mentions after create or content-edit commits. */
@Injectable()
export class MentionNotifier {
  private readonly logger = new Logger(MentionNotifier.name);

  constructor(
    private readonly notifications: NotificationService,
    private readonly prisma: PrismaService,
  ) {}

  async messageMentioned(notice: MessageMentionedNotice): Promise<void> {
    if (notice.mentionRows.length === 0) {
      return;
    }

    const targets = await this.resolveTargets(notice.roomId, notice.authorId, notice.mentionRows);
    const previous = notice.previousMentionRows;
    let toNotify = targets;
    if (previous) {
      const oldTargets = await this.resolveTargets(notice.roomId, notice.authorId, previous);
      const oldIds = new Set(oldTargets.map((row) => row.userId));
      toNotify = targets.filter((row) => !oldIds.has(row.userId));
    }

    for (const target of toNotify) {
      try {
        await this.notifications.notify({
          userId: target.userId,
          type: MESSAGE_MENTIONED_NOTIFICATION_TYPE,
          title: `${notice.authorLabel} mentioned you`,
          body: `${notice.authorLabel} mentioned you in a message.`,
          data: {
            messageId: notice.messageId,
            roomId: notice.roomId,
            mentionKind: target.mentionKind,
          },
          channels: [NotificationChannel.in_app],
        });
      } catch (error) {
        if (error instanceof AppException && error.code === ErrorCode.NOTIFICATION_QUEUE_FAILED) {
          this.logger.error(`Mention notification queue failed for user ${target.userId}`);
          continue;
        }
        throw error;
      }
    }
  }

  private async resolveTargets(
    roomId: string,
    authorId: string,
    mentionRows: MentionRowInput[],
  ): Promise<NotifyTarget[]> {
    const byUser = new Map<string, MessageMentionKind>();

    for (const row of mentionRows) {
      if (row.kind === "USER" && row.userId) {
        byUser.set(row.userId, "USER");
      }
    }

    const hasEveryone = mentionRows.some((row) => row.kind === "EVERYONE");
    if (hasEveryone) {
      const participants = await this.prisma.roomParticipant.findMany({
        where: { roomId },
        select: { userId: true },
      });
      for (const row of participants) {
        if (row.userId === authorId) {
          continue;
        }
        if (!byUser.has(row.userId)) {
          byUser.set(row.userId, "EVERYONE");
        }
      }
    }

    byUser.delete(authorId);

    return [...byUser.entries()].map(([userId, mentionKind]) => ({ userId, mentionKind }));
  }
}
