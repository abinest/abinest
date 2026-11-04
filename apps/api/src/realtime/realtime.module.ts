import { Module, forwardRef } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";

import { PresenceService } from "./presence.service";
import { RealtimePublisher } from "./realtime.publisher";
import { RoomsGateway } from "./rooms.gateway";

@Module({
  imports: [forwardRef(() => AuthModule)],
  providers: [RealtimePublisher, PresenceService, RoomsGateway],
  exports: [RealtimePublisher, PresenceService],
})
export class RealtimeModule {}
