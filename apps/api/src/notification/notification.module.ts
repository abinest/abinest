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
 * Multi-channel notifications over BullMQ. Exposes `NotificationService.notify()`
 * app-wide. Email uses the Mail module; SMS remains a stub until a transport is wired.
 * Loaded only when `NOTIFICATION_ENABLED=true`.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        connection: { url: config.redisUrl },
      }),
    }),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
  ],
  controllers: [NotificationController],
  providers: [
    NotificationService,
    NotificationProcessor,
    ChannelRegistry,
    InAppChannel,
    SmsChannel,
    ...emailChannelProviders,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
