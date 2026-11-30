import { type AppConfigService } from "../config/app-config.service";
import { type SystemSettingsService } from "../system-settings/system-settings.service";

/** Whether a new call may start. A call that already exists only needs LiveKit to be configured. */
export function areCallsEnabled(
  config: Pick<AppConfigService, "callsConfigured">,
  settings: Pick<SystemSettingsService, "get">,
): boolean {
  return config.callsConfigured && settings.get("calls").enabled;
}
