import { Module } from "@nestjs/common";

import { RealtimeModule } from "../realtime/realtime.module";

import { MentionNotifier } from "./mention-notifier";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

@Module({
  imports: [RealtimeModule],
  controllers: [MessagesController],
  providers: [MessagesService, MentionNotifier],
})
export class MessagesModule {}
