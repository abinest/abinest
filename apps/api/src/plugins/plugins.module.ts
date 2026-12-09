import { CacheModule } from "@nestjs/cache-manager";
import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { MessagesModule } from "../messages/messages.module";
import { PluginEmbedsModule } from "../plugin-embeds/plugin-embeds.module";
import { PluginLookupsModule } from "../plugin-lookups/plugin-lookups.module";
import { PluginRoomEventsModule } from "../plugin-room-events/plugin-room-events.module";

import { PluginCommandSearchController } from "./plugin-command-search.controller";
import { PluginCommandGuard } from "./plugin-command.guard";
import { PluginGatewayController } from "./plugin-gateway.controller";
import { PluginHostModule } from "./plugin-host.module";
import { PluginInstaller } from "./plugin-installer";
import { PLUGIN_REGISTRY_FETCH, PluginRegistryClient } from "./plugin-registry.client";
import { PluginRouteAccess } from "./plugin-route-access";
import { PluginUiController } from "./plugin-ui.controller";
import { PluginWatcher } from "./plugin-watcher";
import { PluginsController } from "./plugins.controller";
import { PluginsService } from "./plugins.service";
import { type FetchFn } from "./plugins.types";

@Module({
  // In-memory store; entries set their own TTL, so no module default is configured.
  imports: [
    AuthModule,
    MessagesModule,
    PluginEmbedsModule,
    PluginHostModule,
    PluginLookupsModule,
    PluginRoomEventsModule,
    CacheModule.register(),
  ],
  controllers: [
    PluginsController,
    PluginUiController,
    PluginGatewayController,
    PluginCommandSearchController,
  ],
  providers: [
    PluginCommandGuard,
    PluginRouteAccess,
    PluginsService,
    PluginWatcher,
    PluginRegistryClient,
    PluginInstaller,
    { provide: PLUGIN_REGISTRY_FETCH, useValue: globalThis.fetch satisfies FetchFn },
  ],
})
export class PluginsModule {}
