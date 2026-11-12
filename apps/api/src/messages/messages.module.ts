import { Module } from "@nestjs/common";

import { PluginHostModule } from "../plugins/plugin-host.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { MentionNotifier } from "./mention-notifier";
import { MessageFilesService } from "./message-files.service";
import { MessagesController } from "./messages.controller";
import { MessagesService } from "./messages.service";

@Module({
  imports: [PluginHostModule, RealtimeModule],
  controllers: [MessagesController],
  providers: [MessagesService, MentionNotifier, MessageFilesService],
  exports: [MessageFilesService, MessagesService],
})
export class MessagesModule {}
