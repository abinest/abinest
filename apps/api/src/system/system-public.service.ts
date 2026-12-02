import { type PublicSettings, securityPasswordComplexity } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { areCallsEnabled } from "../calls/calls-enabled";
import { AppConfigService } from "../config/app-config.service";
import { SystemSettingsService } from "../system-settings/system-settings.service";

@Injectable()
export class SystemPublicService {
  constructor(
    private readonly config: AppConfigService,
    private readonly settings: SystemSettingsService,
  ) {}

  read(): PublicSettings {
    // Never spread a settings group here: a field added to it later would become public.
    const { maxByteSize, allowedExtensions, maxAttachments } = this.settings.get("files");
    const { registration, projectCreation, maxJoinLinkDuration } = this.settings.get("access");
    return {
      appName: this.settings.get("general").appName,
      callsEnabled: areCallsEnabled(this.config, this.settings),
      uploadLimits: { maxByteSize, allowedExtensions, maxAttachments },
      access: { registration, projectCreation, maxJoinLinkDuration },
      passwordPolicy: securityPasswordComplexity(this.settings.get("security")),
      passwordResetEnabled: this.settings.get("mail").enabled,
    };
  }
}
