import { Module } from "@nestjs/common";

import { PluginLookupsService } from "./plugin-lookups.service";

@Module({
  providers: [PluginLookupsService],
  exports: [PluginLookupsService],
})
export class PluginLookupsModule {}
