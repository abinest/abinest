import {
  type AuthUser,
  type ResolvedSystemSettings,
  type SystemSettingGroup,
  type SystemSettingsResponse,
} from "@abinest/contracts";
import { Body, Controller, Get, HttpCode, Inject, Param, Patch, Post } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { MailService } from "../mail/mail.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { SYSTEM_CORE_VERSION } from "./update-check.service";

@Controller("system/settings")
@Roles("ADMIN")
export class SystemSettingsController {
  constructor(
    private readonly settings: SystemSettingsService,
    private readonly mail: MailService,
    @Inject(SYSTEM_CORE_VERSION) private readonly version: string,
  ) {}

  @Get()
  read(): SystemSettingsResponse {
    return this.settings.read(this.version);
  }

  /** Sends a fixed message to the caller only; no recipient is accepted from the body. */
  @Post("mail/test")
  @HttpCode(204)
  async sendTestMail(@CurrentUser() caller: AuthUser): Promise<void> {
    await this.mail.sendTemplate({ to: caller.email, template: "system-test", vars: {} });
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
