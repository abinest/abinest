import { Module } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";
import { RealtimeModule } from "../realtime/realtime.module";

import { CallSweeperService } from "./call-sweeper.service";
import { CallsWebhookController } from "./calls-webhook.controller";
import { CallsController } from "./calls.controller";
import { CallsService } from "./calls.service";
import { LIVEKIT_CLIENT, LiveKitServerClient } from "./livekit.client";

@Module({
  imports: [RealtimeModule],
  controllers: [CallsController, CallsWebhookController],
  providers: [
    CallsService,
    CallSweeperService,
    {
      provide: LIVEKIT_CLIENT,
      useFactory: (config: AppConfigService) => new LiveKitServerClient(config),
      inject: [AppConfigService],
    },
  ],
  exports: [CallsService],
})
export class CallsModule {}
