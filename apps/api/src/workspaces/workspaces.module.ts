import { Module } from "@nestjs/common";

import { MessagesModule } from "../messages/messages.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { WorkspacesController } from "./workspaces.controller";
import { WorkspacesService } from "./workspaces.service";

@Module({
  imports: [RealtimeModule, MessagesModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
})
export class WorkspacesModule {}
