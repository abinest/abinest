import { type PluginListItem } from "@abinest/contracts";

import { type PluginCategoryFilter, categoryOf } from "./plugin-listing.ts";

export type PluginFilter = "all" | "installed" | "available";

export function filterPluginItems(
  items: readonly PluginListItem[],
  filter: PluginFilter,
  search: string,
  category: PluginCategoryFilter = "all",
): PluginListItem[] {
  const needle = search.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "installed" && item.install === null) {
      return false;
    }
    if (filter === "available" && (item.install !== null || item.registry === null)) {
      return false;
    }
    if (category !== "all" && categoryOf(item) !== category) {
      return false;
    }
    return (
      needle === "" ||
      [item.pluginId, item.listing.name, item.listing.description].some((text) =>
        text?.toLowerCase().includes(needle),
      )
    );
  });
}

/** Removing the database needs the exact plugin id typed; keeping it needs nothing. */
export function canConfirmUninstall(pluginId: string, purgeData: boolean, typed: string): boolean {
  return !purgeData || typed === pluginId;
}
