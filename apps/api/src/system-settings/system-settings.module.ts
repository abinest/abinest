import { Global, Module } from "@nestjs/common";

import { SettingsCipher } from "./settings-cipher";
import { SystemSettingsService } from "./system-settings.service";

/** Global so every consumer of a migrated env value can read settings without importing it. */
@Global()
@Module({
  providers: [SettingsCipher, SystemSettingsService],
  exports: [SystemSettingsService],
})
export class SystemSettingsModule {}
