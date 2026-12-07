import { Module } from "@nestjs/common";

import { MessagesModule } from "../messages/messages.module";
import { PluginRoomTypesModule } from "../plugins/plugin-room-types.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { WorkspacesController } from "./workspaces.controller";
import { WorkspacesService } from "./workspaces.service";

@Module({
  imports: [RealtimeModule, MessagesModule, PluginRoomTypesModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
})
export class WorkspacesModule {}
