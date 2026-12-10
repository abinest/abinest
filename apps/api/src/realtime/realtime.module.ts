import { Module, forwardRef } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";

import { PluginChannelAccess } from "./plugin-channel-access";
import { PresenceService } from "./presence.service";
import { RealtimePublisher } from "./realtime.publisher";
import { RoomsGateway } from "./rooms.gateway";

@Module({
  imports: [forwardRef(() => AuthModule)],
  providers: [RealtimePublisher, PresenceService, PluginChannelAccess, RoomsGateway],
  exports: [RealtimePublisher, PresenceService, PluginChannelAccess],
})
export class RealtimeModule {}
