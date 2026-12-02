import { type ResolvedSystemSettings, systemSettingDefaults } from "@abinest/contracts";

import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

export function fakeAccessSettings(
  overrides: Partial<ResolvedSystemSettings<"access">> = {},
  security: Partial<ResolvedSystemSettings<"security">> = {},
  mail: Partial<ResolvedSystemSettings<"mail">> = {},
): SystemSettingsService {
  return {
    get: (group: string) => {
      switch (group) {
        case "security":
          return { ...systemSettingDefaults("security"), ...security };
        case "mail":
          return { ...systemSettingDefaults("mail"), ...mail };
        default:
          return { ...systemSettingDefaults("access"), ...overrides };
      }
    },
  } as unknown as SystemSettingsService;
}
