import { systemSettingDefaults, type UploadLimits } from "@abinest/contracts";

import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

export function fakeFilesSettings(overrides: Partial<UploadLimits> = {}): SystemSettingsService {
  return {
    get: () => ({ ...systemSettingDefaults("files"), ...overrides }),
  } as unknown as SystemSettingsService;
}
