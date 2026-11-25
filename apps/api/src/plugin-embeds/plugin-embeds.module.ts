import { Module } from "@nestjs/common";

import { RealtimeModule } from "../realtime/realtime.module";

import { PluginEmbedsService } from "./plugin-embeds.service";

@Module({
  imports: [RealtimeModule],
  providers: [PluginEmbedsService],
  exports: [PluginEmbedsService],
})
export class PluginEmbedsModule {}
