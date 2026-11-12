import { Module } from "@nestjs/common";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginHost } from "./plugin-host";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Module({
  providers: [
    PluginCommandRegistry,
    PluginHost,
    PluginMessageCommandListener,
    PluginMessageGateway,
    PluginRouteRegistry,
  ],
  exports: [PluginCommandRegistry, PluginHost, PluginMessageGateway, PluginRouteRegistry],
})
export class PluginHostModule {}
