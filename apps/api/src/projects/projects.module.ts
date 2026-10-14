import { Module, type Provider } from "@nestjs/common";

import { DisabledJoinNotifier } from "./disabled-join-notifier";
import { JOIN_NOTIFIER } from "./join-notifier";
import { JoinTokensController } from "./join-tokens.controller";
import { NotificationJoinNotifier } from "./notification-join-notifier";
import { ProjectsController } from "./projects.controller";
import { ProjectsService } from "./projects.service";

const joinNotifierProvider: Provider =
  process.env.NOTIFICATION_ENABLED === "true"
    ? { provide: JOIN_NOTIFIER, useClass: NotificationJoinNotifier }
    : { provide: JOIN_NOTIFIER, useClass: DisabledJoinNotifier };

@Module({
  controllers: [ProjectsController, JoinTokensController],
  providers: [ProjectsService, joinNotifierProvider],
})
export class ProjectsModule {}
