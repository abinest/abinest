import { type ResolvedSystemSettings, systemSettingDefaults } from "@abinest/contracts";

import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

export function fakeAccessSettings(
  overrides: Partial<ResolvedSystemSettings<"access">> = {},
  passwordPolicy: Partial<ResolvedSystemSettings<"passwordPolicy">> = {},
): SystemSettingsService {
  return {
    get: (group: string) =>
      group === "passwordPolicy"
        ? { ...systemSettingDefaults("passwordPolicy"), ...passwordPolicy }
        : { ...systemSettingDefaults("access"), ...overrides },
  } as unknown as SystemSettingsService;
}
