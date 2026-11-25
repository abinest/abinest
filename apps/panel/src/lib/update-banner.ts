import {
  SYSTEM_PREFERENCE_KEYS,
  type UpdateStatus,
  type UserPreferences,
} from "@abinest/contracts";

/**
 * The banner shows only for an available update the admin has not dismissed. Missing data
 * (still loading, failed request) hides it, so a failed check never surfaces an error.
 */
export function isUpdateBannerVisible(
  status: UpdateStatus | undefined,
  preferences: UserPreferences | undefined,
): status is UpdateStatus & { status: "available"; latest: string } {
  if (!status || !preferences || status.status !== "available" || status.latest === null) {
    return false;
  }
  return status.latest !== (preferences[SYSTEM_PREFERENCE_KEYS.dismissedUpdateVersion] ?? null);
}
