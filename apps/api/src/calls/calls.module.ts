import { Module } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";
import { RealtimeModule } from "../realtime/realtime.module";

import { CallsController } from "./calls.controller";
import { CallsService } from "./calls.service";
import { LIVEKIT_CLIENT, LiveKitServerClient } from "./livekit.client";

@Module({
  imports: [RealtimeModule],
  controllers: [CallsController],
  providers: [
    CallsService,
    {
      provide: LIVEKIT_CLIENT,
      useFactory: (config: AppConfigService) => new LiveKitServerClient(config),
      inject: [AppConfigService],
    },
  ],
})
export class CallsModule {}
