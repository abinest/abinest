import { type UpdateStatus, updateStatusSchema } from "@abinest/contracts";

import { http } from "./http";

/** Admin-only system endpoints. */
export const systemApi = {
  async getUpdateStatus(): Promise<UpdateStatus> {
    const { data } = await http.get<unknown>("/system/update");
    return updateStatusSchema.parse(data);
  },
};
