import { type PluginUiEntry, pluginUiListSchema } from "@abinest/contracts";

import { http } from "./http";

/** Panel entries of running plugins, for any signed-in user. */
export const pluginsUiApi = {
  async list(): Promise<PluginUiEntry[]> {
    const { data } = await http.get<unknown>("/plugins/ui");
    return pluginUiListSchema.parse(data).data;
  },
};
