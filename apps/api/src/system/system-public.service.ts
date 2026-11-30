import { type PublicInstanceInfo } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { SystemSettingsService } from "../system-settings/system-settings.service";

@Injectable()
export class SystemPublicService {
  constructor(private readonly settings: SystemSettingsService) {}

  read(): PublicInstanceInfo {
    // Never spread a settings group here: a field added to it later would become public.
    return { appName: this.settings.get("general").appName };
  }
}
