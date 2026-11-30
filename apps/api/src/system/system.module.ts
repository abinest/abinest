import { CacheModule } from "@nestjs/cache-manager";
import { Module } from "@nestjs/common";

import { findPackageVersion } from "../plugins/host-versions";
import { type FetchFn } from "../plugins/plugins.types";

import { SystemPublicController } from "./system-public.controller";
import { SystemPublicService } from "./system-public.service";
import { SystemSettingsController } from "./system-settings.controller";
import { SystemController } from "./system.controller";
import {
  SYSTEM_CORE_VERSION,
  SYSTEM_UPDATE_FETCH,
  UpdateCheckService,
} from "./update-check.service";

@Module({
  imports: [CacheModule.register()],
  controllers: [SystemController, SystemSettingsController, SystemPublicController],
  providers: [
    UpdateCheckService,
    SystemPublicService,
    { provide: SYSTEM_UPDATE_FETCH, useValue: globalThis.fetch satisfies FetchFn },
    {
      provide: SYSTEM_CORE_VERSION,
      useFactory: () => findPackageVersion(__dirname, "@abinest/api"),
    },
  ],
})
export class SystemModule {}
