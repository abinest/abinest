import {
  type ResolvedSystemSettings,
  type SystemSettingGroup,
  systemSettingGroupResponseSchema,
  type SystemSettingPatch,
  type SystemSettingsResponse,
  systemSettingsResponseSchema,
  type UpdateStatus,
  updateStatusSchema,
} from "@abinest/contracts";

import { http } from "./http";

/** Admin-only system endpoints. */
export const systemApi = {
  async getUpdateStatus(): Promise<UpdateStatus> {
    const { data } = await http.get<unknown>("/system/update");
    return updateStatusSchema.parse(data);
  },

  async getSystemSettings(): Promise<SystemSettingsResponse> {
    const { data } = await http.get<unknown>("/system/settings");
    return systemSettingsResponseSchema.parse(data);
  },

  /** Answers with the whole group as stored, secrets redacted. */
  async patchSystemSettings<G extends SystemSettingGroup>(
    group: G,
    body: SystemSettingPatch<G>,
  ): Promise<ResolvedSystemSettings<G>> {
    const { data } = await http.patch<unknown>(`/system/settings/${group}`, body);
    return systemSettingGroupResponseSchema(group).parse(data);
  },

  /** Goes to the signed-in admin's own address. */
  async sendTestMail(): Promise<void> {
    await http.post("/system/settings/mail/test");
  },
};
