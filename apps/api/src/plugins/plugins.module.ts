import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";

import { PluginGatewayController } from "./plugin-gateway.controller";
import { PluginHostModule } from "./plugin-host.module";
import { PluginsController } from "./plugins.controller";
import { PluginsService } from "./plugins.service";

@Module({
  imports: [AuthModule, MessagesModule, PluginHostModule],
  controllers: [PluginsController, PluginGatewayController],
  providers: [PluginsService],
})
export class PluginsModule {}
