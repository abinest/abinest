import { Module } from "@nestjs/common";

import { MessagesModule } from "../messages/messages.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { RoomsController } from "./rooms.controller";
import { RoomsService } from "./rooms.service";

@Module({
  imports: [RealtimeModule, MessagesModule],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
