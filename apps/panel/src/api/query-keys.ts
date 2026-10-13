/**
 * Central registry of TanStack Query keys. Keep all keys here so caches are
 * invalidated consistently and never diverge across composables.
 */
export const queryKeys = {
  auth: {
    me: ["auth", "me"] as const,
  },
  users: {
    all: ["users"] as const,
    list: (filter: { role?: string; email?: string }) => ["users", "list", filter] as const,
    detail: (id: string) => ["users", "detail", id] as const,
  },
  projects: {
    all: ["projects"] as const,
    list: ["projects", "list"] as const,
    detail: (slug: string) => ["projects", "detail", slug] as const,
  },
  timesheet: {
    week: (week: string) => ["timesheet", week] as const,
    entries: (slug: string, q: string) => ["timesheet", "entries", slug, q] as const,
  },
} as const;
