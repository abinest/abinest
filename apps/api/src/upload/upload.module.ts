import { Global, Module } from "@nestjs/common";
import { MulterModule } from "@nestjs/platform-express";

import { SystemSettingsService } from "../system-settings/system-settings.service";

import { adminUploadOptions } from "./upload.options";

/** Without this module `FileInterceptor` silently runs with no limits at all. */
@Global()
@Module({
  imports: [
    MulterModule.registerAsync({ inject: [SystemSettingsService], useFactory: adminUploadOptions }),
  ],
  exports: [MulterModule],
})
export class UploadModule {}
