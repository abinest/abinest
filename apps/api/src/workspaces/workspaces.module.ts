import { Module } from "@nestjs/common";

import { RealtimeModule } from "../realtime/realtime.module";

import { WorkspacesController } from "./workspaces.controller";
import { WorkspacesService } from "./workspaces.service";

@Module({
  imports: [RealtimeModule],
  controllers: [WorkspacesController],
  providers: [WorkspacesService],
})
export class WorkspacesModule {}
