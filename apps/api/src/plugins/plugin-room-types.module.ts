import { Module } from "@nestjs/common";

import { PluginRoomTypeRegistry } from "./plugin-room-type-registry";

// Separate from PluginHostModule so feature modules can read room types without the host.
@Module({
  providers: [PluginRoomTypeRegistry],
  exports: [PluginRoomTypeRegistry],
})
export class PluginRoomTypesModule {}
