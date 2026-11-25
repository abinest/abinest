import {
  type AuthUser,
  type ResolvedSystemSettings,
  type SystemSettingGroup,
  type SystemSettingsResponse,
} from "@abinest/contracts";
import { Body, Controller, Get, Inject, Param, Patch } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { SYSTEM_CORE_VERSION } from "./update-check.service";

@Controller("system/settings")
@Roles("ADMIN")
export class SystemSettingsController {
  constructor(
    private readonly settings: SystemSettingsService,
    @Inject(SYSTEM_CORE_VERSION) private readonly version: string,
  ) {}

  @Get()
  read(): SystemSettingsResponse {
    return this.settings.read(this.version);
  }

  /** The body schema depends on `:group`, so the service validates it (design D7). */
  @Patch(":group")
  patch(
    @Param("group") group: string,
    @Body() body: unknown,
    @CurrentUser() caller: AuthUser,
  ): Promise<ResolvedSystemSettings<SystemSettingGroup>> {
    return this.settings.patch(group, body, caller);
  }
}
