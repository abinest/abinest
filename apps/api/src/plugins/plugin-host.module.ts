import { Module } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PLUGIN_DDL, PluginHost } from "./plugin-host";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Module({
  providers: [
    PluginCommandRegistry,
    PluginHost,
    {
      provide: PLUGIN_DDL,
      useFactory: (prisma: PrismaService) => (statement: string) =>
        // Prisma Client has no DDL API; callers pass only schema names derived from validated plugin ids.
        prisma.$executeRawUnsafe(statement),
      inject: [PrismaService],
    },
    PluginMessageCommandListener,
    PluginMessageGateway,
    PluginRouteRegistry,
  ],
  exports: [PluginCommandRegistry, PluginHost, PluginMessageGateway, PluginRouteRegistry],
})
export class PluginHostModule {}
