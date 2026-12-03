import { Module } from "@nestjs/common";

import { CallsModule } from "../calls/calls.module";
import { MessagesModule } from "../messages/messages.module";
import { RealtimeModule } from "../realtime/realtime.module";

import { RoomsController } from "./rooms.controller";
import { RoomsService } from "./rooms.service";

@Module({
  imports: [RealtimeModule, MessagesModule, CallsModule],
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
