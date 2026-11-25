import {
  type UpdatePreferencesInput,
  type UserPreferences,
  updatePreferencesSchema,
  userPreferencesSchema,
} from "@abinest/contracts";

import { http } from "./http";

/** Caller preferences, keyed by the stored preference key. */
export const preferencesApi = {
  async get(): Promise<UserPreferences> {
    const { data } = await http.get<unknown>("/preferences");
    return userPreferencesSchema.parse(data);
  },

  async update(input: UpdatePreferencesInput): Promise<UserPreferences> {
    const body = updatePreferencesSchema.parse(input);
    const { data } = await http.patch<unknown>("/preferences", body);
    return userPreferencesSchema.parse(data);
  },
};
