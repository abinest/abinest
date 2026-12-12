import {
  type PluginList,
  type PluginListItem,
  pluginListItemSchema,
  pluginListSchema,
} from "@abinest/contracts";

import { http } from "./http";

/** Admin plugin-management endpoints. Responses with a body are checked against the shared contracts. */
export const pluginsApi = {
  async list(): Promise<PluginList> {
    const { data } = await http.get<unknown>("/plugins");
    return pluginListSchema.parse(data);
  },

  /** `url` is the absolute path the list gave out, so the client's `/api/v1` base is dropped. */
  async changelog(url: string): Promise<string> {
    const { data } = await http.get<string>(url, { baseURL: "", responseType: "text" });
    return data;
  },

  /** Sends no `version`: the host installs the newest compatible release. */
  async install(pluginId: string): Promise<PluginListItem> {
    const { data } = await http.post<unknown>("/plugins", { pluginId });
    return pluginListItemSchema.parse(data);
  },

  async update(pluginId: string): Promise<PluginListItem> {
    const { data } = await http.post<unknown>(
      `/plugins/${encodeURIComponent(pluginId)}/update`,
      {},
    );
    return pluginListItemSchema.parse(data);
  },

  async setEnabled(pluginId: string, enabled: boolean): Promise<PluginListItem> {
    const { data } = await http.patch<unknown>(`/plugins/${encodeURIComponent(pluginId)}`, {
      enabled,
    });
    return pluginListItemSchema.parse(data);
  },

  async uninstall(pluginId: string, options: { purgeData?: boolean } = {}): Promise<void> {
    await http.delete(`/plugins/${encodeURIComponent(pluginId)}`, {
      params: options.purgeData ? { purgeData: "true" } : undefined,
    });
  },
};
