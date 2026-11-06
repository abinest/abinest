import { Module } from "@nestjs/common";

import { PreferencesController } from "./preferences.controller";
import { UserPreferencesService } from "./user-preferences.service";

@Module({
  controllers: [PreferencesController],
  providers: [UserPreferencesService],
  exports: [UserPreferencesService],
})
export class PreferencesModule {}
