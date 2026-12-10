import { Module } from "@nestjs/common";

import { PluginChannelRegistry } from "./plugin-channel-registry";

// Separate from PluginHostModule so feature modules can read channels without the host.
@Module({
  providers: [PluginChannelRegistry],
  exports: [PluginChannelRegistry],
})
export class PluginChannelRegistryModule {}
