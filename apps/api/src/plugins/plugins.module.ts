import { PluginHost } from "@app/plugin-sdk-server";
import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";

import { PluginGatewayController } from "./plugin-gateway.controller";
import { createPluginHost } from "./plugin-host.provider";
import { PluginsController } from "./plugins.controller";
import { PluginsService } from "./plugins.service";

@Module({
  imports: [AuthModule],
  controllers: [PluginsController, PluginGatewayController],
  providers: [
    {
      provide: PluginHost,
      useFactory: createPluginHost,
    },
    PluginsService,
  ],
})
export class PluginsModule {}
