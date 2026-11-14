import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";

import { PluginGatewayController } from "./plugin-gateway.controller";
import { PluginHostModule } from "./plugin-host.module";
import { PluginUiController } from "./plugin-ui.controller";
import { PluginWatcher } from "./plugin-watcher";
import { PluginsController } from "./plugins.controller";
import { PluginsService } from "./plugins.service";

@Module({
  imports: [AuthModule, MessagesModule, PluginHostModule],
  controllers: [PluginsController, PluginUiController, PluginGatewayController],
  providers: [PluginsService, PluginWatcher],
})
export class PluginsModule {}
