import { PLUGIN_CATEGORIES, type PluginCategory, type PluginListItem } from "@abinest/contracts";

export type PluginCategoryFilter = PluginCategory | "all";

export function entryTitle(item: PluginListItem): string {
  return item.listing.name ?? item.pluginId;
}

export function avatarLetter(title: string): string {
  // Spread instead of charAt, so a name that starts with an emoji is not cut in half.
  return ([...title][0] ?? "").toUpperCase();
}

// The manifest accepts categories this build does not know yet.
export function categoryOf(item: PluginListItem): PluginCategory | null {
  const { category } = item.listing;
  if (category === null) {
    return null;
  }
  return PLUGIN_CATEGORIES.find((known) => known === category) ?? "other";
}

export function offeredCategories(items: readonly PluginListItem[]): PluginCategory[] {
  const used = new Set(items.map(categoryOf));
  return PLUGIN_CATEGORIES.filter((category) => used.has(category));
}
