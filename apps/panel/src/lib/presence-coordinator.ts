import { type DisplayedPresence, PRESENCE_WATCH_MAX_IDS } from "@abinest/contracts";

/** Pure helpers for the panel presence watch coordinator (unit-testable). */

export function unionPresenceIds(surfaces: Iterable<Iterable<string>>): string[] {
  const all = new Set<string>();
  for (const surface of surfaces) {
    for (const id of surface) {
      if (id.length > 0) {
        all.add(id);
      }
    }
  }
  return [...all];
}

/** Client caps before emit so an oversized union never replaces a valid server watch. */
export function capPresenceWatchIds(ids: string[]): string[] {
  if (ids.length <= PRESENCE_WATCH_MAX_IDS) {
    return ids;
  }
  return ids.slice(0, PRESENCE_WATCH_MAX_IDS);
}

export function applyPresenceSnapshot(
  current: Record<string, DisplayedPresence>,
  watchedIds: string[],
  statuses: Record<string, DisplayedPresence>,
): Record<string, DisplayedPresence> {
  const next = { ...current };
  for (const id of watchedIds) {
    next[id] = statuses[id] ?? "OFFLINE";
  }
  return next;
}

export function applyPresenceUpdated(
  current: Record<string, DisplayedPresence>,
  userId: string,
  status: DisplayedPresence,
): Record<string, DisplayedPresence> {
  if (current[userId] === status) {
    return current;
  }
  return { ...current, [userId]: status };
}

export function readPresenceStatus(
  current: Record<string, DisplayedPresence>,
  userId: string | null | undefined,
): DisplayedPresence {
  if (!userId) {
    return "OFFLINE";
  }
  return current[userId] ?? "OFFLINE";
}
