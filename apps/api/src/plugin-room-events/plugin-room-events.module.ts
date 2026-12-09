import { Module } from "@nestjs/common";

import { RealtimeModule } from "../realtime/realtime.module";

import { PluginRoomEventsService } from "./plugin-room-events.service";

@Module({
  imports: [RealtimeModule],
  providers: [PluginRoomEventsService],
  exports: [PluginRoomEventsService],
})
export class PluginRoomEventsModule {}
