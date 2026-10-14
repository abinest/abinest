import { Module } from "@nestjs/common";

import { JoinTokensController } from "./join-tokens.controller";
import { ProjectNotifier } from "./project-notifier";
import { ProjectsController } from "./projects.controller";
import { ProjectsService } from "./projects.service";

@Module({
  controllers: [ProjectsController, JoinTokensController],
  providers: [ProjectsService, ProjectNotifier],
})
export class ProjectsModule {}
