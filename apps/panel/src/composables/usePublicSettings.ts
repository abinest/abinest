import {
  type PasswordComplexity,
  type PublicSettings,
  systemSettingDefaults,
  type UploadLimits,
} from "@abinest/contracts";
import { useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, type ComputedRef } from "vue";

import { publicSettingsApi } from "@/api/public-settings.api";
import { queryKeys } from "@/api/query-keys";

export const APP_NAME_STORAGE_KEY = "abinest.appName";
const DEFAULT_APP_NAME = "abinest";

function defaultAccess(): PublicSettings["access"] {
  const { registration, projectCreation, maxJoinLinkDuration } = systemSettingDefaults("access");
  return { registration, projectCreation, maxJoinLinkDuration };
}

function defaultPasswordPolicy(): PasswordComplexity {
  const { minLength, requireUppercase, requireLowercase, requireDigit, requireSymbol } =
    systemSettingDefaults("passwordPolicy");
  return { minLength, requireUppercase, requireLowercase, requireDigit, requireSymbol };
}

// Storage can throw in private windows or when site data is blocked.
function readStoredName(): string | null {
  try {
    return localStorage.getItem(APP_NAME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeName(name: string): void {
  try {
    localStorage.setItem(APP_NAME_STORAGE_KEY, name);
  } catch {
    // Only the next visit's first paint depends on it.
  }
}

const publicSettingsQuery = {
  queryKey: queryKeys.system.public,
  async queryFn() {
    const next = await publicSettingsApi.read();
    storeName(next.appName);
    return next;
  },
};

export function usePublicSettings(): {
  appName: ComputedRef<string>;
  /** Not stored like the name: offering a call needs a current answer. */
  callsEnabled: ComputedRef<boolean>;
  /** The defaults while unknown: the API still rejects what a setting forbids. */
  access: ComputedRef<PublicSettings["access"]>;
  /** The defaults while unknown: the API still decides whether a password is accepted. */
  passwordPolicy: ComputedRef<PasswordComplexity>;
  /** Null while unknown, so a screen can tell "not offered" from "not loaded yet". */
  passwordResetEnabled: ComputedRef<boolean | null>;
  /** Null while unknown. */
  uploadLimits: ComputedRef<UploadLimits | null>;
  /** Reads again, resolving to null when the read fails. */
  readUploadLimits: () => Promise<UploadLimits | null>;
  refresh: () => Promise<void>;
} {
  const queryClient = useQueryClient();
  const stored = readStoredName();
  const settings = useQuery({ ...publicSettingsQuery, refetchOnWindowFocus: "always" });
  return {
    appName: computed(() => settings.data.value?.appName ?? stored ?? DEFAULT_APP_NAME),
    callsEnabled: computed(() => settings.data.value?.callsEnabled === true),
    access: computed(() => settings.data.value?.access ?? defaultAccess()),
    passwordPolicy: computed(() => settings.data.value?.passwordPolicy ?? defaultPasswordPolicy()),
    passwordResetEnabled: computed(() => settings.data.value?.passwordResetEnabled ?? null),
    uploadLimits: computed(() => settings.data.value?.uploadLimits ?? null),
    async readUploadLimits() {
      try {
        // A send is waiting on this, so a failure is not retried.
        const next = await queryClient.fetchQuery({
          ...publicSettingsQuery,
          staleTime: 0,
          retry: false,
        });
        return next.uploadLimits;
      } catch {
        return null;
      }
    },
    refresh: () => queryClient.invalidateQueries({ queryKey: queryKeys.system.public }),
  };
}
