import { Module } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { PLUGIN_HOST_VERSIONS, readHostVersions } from "./host-versions";
import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEmbedGateway } from "./plugin-embed-gateway";
import { PLUGIN_DDL, PluginHost } from "./plugin-host";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRoomTypesModule } from "./plugin-room-types.module";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Module({
  imports: [PluginRoomTypesModule],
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
    { provide: PLUGIN_HOST_VERSIONS, useFactory: readHostVersions },
    PluginEmbedGateway,
    PluginMessageCommandListener,
    PluginMessageGateway,
    PluginRouteRegistry,
  ],
  exports: [
    PluginCommandRegistry,
    PluginEmbedGateway,
    PluginHost,
    PluginMessageGateway,
    PluginRouteRegistry,
    PluginRoomTypesModule,
    PLUGIN_HOST_VERSIONS,
  ],
})
export class PluginHostModule {}
