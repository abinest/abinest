import { Module } from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";

import { PLUGIN_HOST_VERSIONS, readHostVersions } from "./host-versions";
import { PluginChannelRegistryModule } from "./plugin-channel-registry.module";
import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEmbedGateway } from "./plugin-embed-gateway";
import { PLUGIN_DDL, PluginHost } from "./plugin-host";
import { PluginLookupGateway } from "./plugin-lookup-gateway";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";
import { PluginMessageGateway } from "./plugin-message-gateway";
import { PluginRoomEventGateway } from "./plugin-room-event-gateway";
import { PluginRoomTypesModule } from "./plugin-room-types.module";
import { PluginRouteRegistry } from "./plugin-route-registry";

@Module({
  imports: [PluginChannelRegistryModule, PluginRoomTypesModule],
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
    PluginLookupGateway,
    PluginMessageCommandListener,
    PluginMessageGateway,
    PluginRoomEventGateway,
    PluginRouteRegistry,
  ],
  exports: [
    PluginCommandRegistry,
    PluginEmbedGateway,
    PluginHost,
    PluginLookupGateway,
    PluginMessageGateway,
    PluginRoomEventGateway,
    PluginRouteRegistry,
    PluginRoomTypesModule,
    PLUGIN_HOST_VERSIONS,
  ],
})
export class PluginHostModule {}
