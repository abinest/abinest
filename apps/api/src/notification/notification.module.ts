import { BullModule } from "@nestjs/bullmq";
import { Global, Module, type Provider } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";

import { ChannelRegistry } from "./channels/channel.registry";
import { EmailChannel } from "./channels/email.channel";
import { InAppChannel } from "./channels/in-app.channel";
import { SmsChannel } from "./channels/sms.channel";
import { NOTIFICATIONS_QUEUE } from "./notification.constants";
import { NotificationController } from "./notification.controller";
import { NotificationProcessor } from "./notification.processor";
import { NotificationService } from "./notification.service";

/** Email channel needs MailService; only register when the email channel is on. */
const emailChannelProviders: Provider[] =
  process.env.NOTIFICATION_EMAIL_ENABLED === "true" ? [EmailChannel] : [];

/**
 * BullMQ worker and channel adapters need Redis. They stay unwired when
 * `NOTIFICATION_ENABLED` is false so the process can boot without it.
 */
const notificationRuntime =
  process.env.NOTIFICATION_ENABLED === "true"
    ? {
        imports: [
          BullModule.forRootAsync({
            inject: [AppConfigService],
            useFactory: (config: AppConfigService) => ({
              connection: { url: config.redisUrl },
            }),
          }),
          BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
        ],
        providers: [
          NotificationProcessor,
          ChannelRegistry,
          InAppChannel,
          SmsChannel,
          ...emailChannelProviders,
        ] satisfies Provider[],
      }
    : { imports: [], providers: [] satisfies Provider[] };

/**
 * Always loaded. `NotificationService` no-ops and logs when notifications are
 * disabled. The queue and worker exist only when `NOTIFICATION_ENABLED=true`.
 */
@Global()
@Module({
  imports: notificationRuntime.imports,
  controllers: [NotificationController],
  providers: [NotificationService, ...notificationRuntime.providers],
  exports: [NotificationService],
})
export class NotificationModule {}
