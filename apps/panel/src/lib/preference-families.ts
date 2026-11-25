import { isSystemPreferenceKey } from "@abinest/contracts";

const FAMILY_RANK: Record<string, number> = {
  appearance: 0,
  notifications: 1,
};

export function familyOf(key: string): string {
  const dot = key.indexOf(".");
  return dot === -1 ? key : key.slice(0, dot);
}

/**
 * Preferences page sections, in display order. System keys reach admins in the same document
 * but are never user-editable, so they never become a section.
 */
export function preferenceFamilyIds(keys: readonly string[]): string[] {
  const ids = new Set(keys.filter((key) => !isSystemPreferenceKey(key)).map(familyOf));
  return [...ids].sort((left, right) => (FAMILY_RANK[left] ?? 2) - (FAMILY_RANK[right] ?? 2));
}
