import { type ResolvedSystemSettings, systemSettingDefaults } from "@abinest/contracts";

import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

export function fakeAccessSettings(
  overrides: Partial<ResolvedSystemSettings<"access">> = {},
  passwordPolicy: Partial<ResolvedSystemSettings<"passwordPolicy">> = {},
  others: {
    auth?: Partial<ResolvedSystemSettings<"auth">>;
    mail?: Partial<ResolvedSystemSettings<"mail">>;
  } = {},
): SystemSettingsService {
  return {
    get: (group: string) => {
      switch (group) {
        case "passwordPolicy":
          return { ...systemSettingDefaults("passwordPolicy"), ...passwordPolicy };
        case "auth":
          return { ...systemSettingDefaults("auth"), ...others.auth };
        case "mail":
          return { ...systemSettingDefaults("mail"), ...others.mail };
        default:
          return { ...systemSettingDefaults("access"), ...overrides };
      }
    },
  } as unknown as SystemSettingsService;
}
