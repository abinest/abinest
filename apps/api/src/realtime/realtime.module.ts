import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";

import { RealtimePublisher } from "./realtime.publisher";
import { RoomsGateway } from "./rooms.gateway";

@Module({
  imports: [AuthModule],
  providers: [RealtimePublisher, RoomsGateway],
  exports: [RealtimePublisher],
})
export class RealtimeModule {}
