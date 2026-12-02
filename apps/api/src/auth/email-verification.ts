import { type SystemSettingsService } from "../system-settings/system-settings.service";

/** The setting only counts while mail can deliver the code. */
export function isEmailVerificationRequired(settings: SystemSettingsService): boolean {
  return settings.get("security").emailVerificationRequired && settings.get("mail").enabled;
}
