import { Module } from "@nestjs/common";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEventDispatcher } from "./plugin-event-dispatcher";
import { PluginHost } from "./plugin-host";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Module({
  providers: [
    PluginCommandRegistry,
    PluginEventDispatcher,
    PluginHost,
    PluginMessageCommandListener,
    PluginMessageGateway,
    PluginRouteRegistry,
  ],
  exports: [
    PluginCommandRegistry,
    PluginEventDispatcher,
    PluginHost,
    PluginMessageGateway,
    PluginRouteRegistry,
  ],
})
export class PluginHostModule {}
