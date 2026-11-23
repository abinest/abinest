import { Module } from "@nestjs/common";

import { PluginEmbedsModule } from "../plugin-embeds/plugin-embeds.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { MentionNotifier } from "./mention-notifier";
import { MessageCreateGuards } from "./message-create-guards";
import { MessageFilesService } from "./message-files.service";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

@Module({
  imports: [PluginEmbedsModule, RealtimeModule],
  controllers: [MessagesController],
  providers: [MessagesService, MentionNotifier, MessageFilesService, MessageCreateGuards],
  exports: [MessageCreateGuards, MessageFilesService, MessagesService],
})
export class MessagesModule {}
