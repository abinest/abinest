import { ErrorCode, NotificationChannel } from "@app/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { NotificationService } from "../notification/notification.service";

import { type JoinJoinedNotice, type JoinNotifier } from "./join-notifier";

/** Writes one in-app notification per project admin after a new member joins. */
@Injectable()
export class NotificationJoinNotifier implements JoinNotifier {
  private readonly logger = new Logger(NotificationJoinNotifier.name);

  constructor(private readonly notifications: NotificationService) {}

  async joined(notice: JoinJoinedNotice): Promise<void> {
    const recipients = notice.adminUserIds.filter((userId) => userId !== notice.joinedUserId);

    for (const userId of recipients) {
      try {
        await this.notifications.notify({
          userId,
          type: "project.member_joined",
          title: `${notice.joinedUserEmail} joined ${notice.projectName}`,
          body: `${notice.joinedUserEmail} joined the project ${notice.projectName}.`,
          data: {
            projectSlug: notice.projectSlug,
            joinedUserId: notice.joinedUserId,
          },
          channels: [NotificationChannel.in_app],
        });
      } catch (error) {
        if (error instanceof AppException && error.code === ErrorCode.NOTIFICATION_QUEUE_FAILED) {
          this.logger.error(`Join notification queue failed for admin ${userId}`);
          continue;
        }
        throw error;
      }
    }
  }
}
