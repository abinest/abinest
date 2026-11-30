import { type PublicSettings, publicSettingsSchema } from "@abinest/contracts";

import { http } from "./http";

export const publicSettingsApi = {
  async read(): Promise<PublicSettings> {
    const { data } = await http.get<unknown>("/system/public");
    return publicSettingsSchema.parse(data);
  },
};
