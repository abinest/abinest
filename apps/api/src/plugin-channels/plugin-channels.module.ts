import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { PluginChannelRegistryModule } from "../plugins/plugin-channel-registry.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { PluginChannelsService } from "./plugin-channels.service";

@Module({
  imports: [AuthModule, PluginChannelRegistryModule, RealtimeModule],
  providers: [PluginChannelsService],
  exports: [PluginChannelsService],
})
export class PluginChannelsModule {}
