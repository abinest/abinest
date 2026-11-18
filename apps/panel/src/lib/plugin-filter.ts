import { type PluginListItem } from "@abinest/contracts";

export type PluginFilter = "all" | "installed" | "available";

/** Combines the installation filter with a case-insensitive id search. */
export function filterPluginItems(
  items: readonly PluginListItem[],
  filter: PluginFilter,
  search: string,
): PluginListItem[] {
  const needle = search.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "installed" && item.install === null) {
      return false;
    }
    if (filter === "available" && (item.install !== null || item.registry === null)) {
      return false;
    }
    return needle === "" || item.pluginId.toLowerCase().includes(needle);
  });
}

/** Removing the database needs the exact plugin id typed; keeping it needs nothing. */
export function canConfirmUninstall(pluginId: string, purgeData: boolean, typed: string): boolean {
  return !purgeData || typed === pluginId;
}
