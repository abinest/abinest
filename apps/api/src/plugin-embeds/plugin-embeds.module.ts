import { Module } from "@nestjs/common";

import { PluginEmbedsService } from "./plugin-embeds.service";

@Module({
  providers: [PluginEmbedsService],
  exports: [PluginEmbedsService],
})
export class PluginEmbedsModule {}
