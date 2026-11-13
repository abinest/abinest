import { NotificationChannel } from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";

import { AppConfigService } from "../../config/app-config.service";

import {
  type NotificationChannelAdapter,
  type NotificationSendContext,
} from "./notification-channel";

/**
 * SMS channel stub. Logs the payload until a real SMS provider is wired.
 * Enable via `NOTIFICATION_SMS_ENABLED=true` when ready.
 */
@Injectable()
export class SmsChannel implements NotificationChannelAdapter {
  readonly channel = NotificationChannel.sms;
  private readonly logger = new Logger(SmsChannel.name);

  constructor(private readonly config: AppConfigService) {}

  isEnabled(): boolean {
    return this.config.notification.smsEnabled;
  }

  send(ctx: NotificationSendContext): Promise<void> {
    this.logger.log(
      `SMS channel stub (not sent): notificationId=${ctx.notificationId} userId=${ctx.userId} type=${ctx.type}`,
    );
    return Promise.resolve();
  }
}
