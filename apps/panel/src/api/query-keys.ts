/**
 * Central registry of TanStack Query keys. Keep all keys here so caches are
 * invalidated consistently and never diverge across composables.
 */
export const queryKeys = {
  auth: {
    me: ["auth", "me"] as const,
  },
} as const;
