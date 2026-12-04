import { BullModule } from "@nestjs/bullmq";
import { Global, Module, type Provider } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";
import { RealtimeModule } from "../realtime/realtime.module";

import { ChannelRegistry } from "./channels/channel.registry";
import { EmailChannel } from "./channels/email.channel";
import { InAppChannel } from "./channels/in-app.channel";
import { SmsChannel } from "./channels/sms.channel";
import { DeliveryRunner } from "./delivery-runner";
import { NOTIFICATIONS_QUEUE } from "./notification.constants";
import { NotificationController } from "./notification.controller";
import { NotificationDispatcher } from "./notification.dispatcher";
import { NotificationProcessor } from "./notification.processor";
import { NotificationService } from "./notification.service";

/**
 * The BullMQ queue and worker are wired only when `REDIS_URL` is set, so the process boots
 * without Redis. `NotificationDispatcher` then delivers in-process.
 */
const queueRuntime =
  (process.env.REDIS_URL ?? "") !== ""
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
        providers: [NotificationProcessor] satisfies Provider[],
      }
    : { imports: [], providers: [] satisfies Provider[] };

/** Notifications are always on; only the delivery backend depends on the environment. */
@Global()
@Module({
  imports: [RealtimeModule, ...queueRuntime.imports],
  controllers: [NotificationController],
  providers: [
    NotificationService,
    NotificationDispatcher,
    DeliveryRunner,
    ChannelRegistry,
    InAppChannel,
    SmsChannel,
    EmailChannel,
    ...queueRuntime.providers,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
