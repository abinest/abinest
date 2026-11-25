import { ErrorCode, NotificationChannel } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppException } from "../../common/errors/app.exception";
import { AppConfigService } from "../../config/app-config.service";
import { MailService } from "../../mail/mail.service";
import { PrismaService } from "../../prisma/prisma.service";

import {
  type NotificationChannelAdapter,
  type NotificationSendContext,
} from "./notification-channel";

/**
 * Delivers notifications over email via the Mail module (MJML template + SMTP).
 * Enable with `NOTIFICATION_EMAIL_ENABLED=true`.
 */
@Injectable()
export class EmailChannel implements NotificationChannelAdapter {
  readonly channel = NotificationChannel.email;
  private readonly logger = new Logger(EmailChannel.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
  ) {}

  isEnabled(): boolean {
    return this.config.notification.emailEnabled;
  }

  async send(ctx: NotificationSendContext): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { email: true },
    });

    if (!user?.email) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, {
        detail: "Cannot send notification email: user has no email address.",
      });
    }

    await this.mail.sendTemplate({
      to: user.email,
      template: "notification",
      vars: {
        title: ctx.title,
        body: ctx.body,
      },
    });

    this.logger.log(
      `Notification email sent: notificationId=${ctx.notificationId} userId=${ctx.userId} type=${ctx.type}`,
    );
  }
}
