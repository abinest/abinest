import { ErrorCode, NotificationChannel } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { NotificationService } from "../notification/notification.service";

/** Facts a project notification needs after a member joins. */
export interface ProjectMemberJoinedNotice {
  projectId: string;
  projectSlug: string;
  projectName: string;
  joinedUserId: string;
  joinedUserEmail: string;
  adminUserIds: string[];
}

/** Project-scoped notifications. Callers stay unaware of the queue. */
@Injectable()
export class ProjectNotifier {
  private readonly logger = new Logger(ProjectNotifier.name);

  constructor(private readonly notifications: NotificationService) {}

  async memberJoined(notice: ProjectMemberJoinedNotice): Promise<void> {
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
            projectName: notice.projectName,
            joinedUserEmail: notice.joinedUserEmail,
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
