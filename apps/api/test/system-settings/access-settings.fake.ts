import { type ResolvedSystemSettings, systemSettingDefaults } from "@abinest/contracts";

import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

export function fakeAccessSettings(
  overrides: Partial<ResolvedSystemSettings<"access">> = {},
): SystemSettingsService {
  return {
    get: () => ({ ...systemSettingDefaults("access"), ...overrides }),
  } as unknown as SystemSettingsService;
}
