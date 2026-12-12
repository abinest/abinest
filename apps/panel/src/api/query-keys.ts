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
    members: (slug: string) => ["projects", "members", slug] as const,
    joinTokens: (slug: string) => ["projects", "join-tokens", slug] as const,
  },
  joinTokens: {
    preview: (token: string) => ["join-tokens", "preview", token] as const,
  },
  preferences: ["preferences"] as const,
  system: {
    update: ["system", "update"] as const,
    settings: ["system", "settings"] as const,
    public: ["system", "public"] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    bell: {
      unread: ["notifications", "bell", "unread"] as const,
      read: ["notifications", "bell", "read"] as const,
    },
    mentions: {
      list: ["notifications", "mentions"] as const,
      unread: ["notifications", "mentions", "unread"] as const,
    },
  },
  timesheet: {
    week: (week: string) => ["timesheet", week] as const,
    entries: (slug: string, q: string) => ["timesheet", "entries", slug, q] as const,
  },
  plugins: {
    list: ["plugins", "list"] as const,
    changelog: (url: string) => ["plugins", "changelog", url] as const,
    roomTypes: ["plugins", "room-types"] as const,
  },
  commands: {
    all: ["commands"] as const,
    room: (roomId: string) => ["commands", roomId] as const,
  },
  directory: ["directory"] as const,
  /** Prefixed by `directory`, so invalidating or patching that key reaches both variants. */
  directoryWithHidden: ["directory", "with-hidden"] as const,
  search: {
    grouped: (q: string) => ["search", "grouped", q] as const,
  },
  rooms: {
    detail: (id: string) => ["rooms", id] as const,
    messages: (roomId: string) => ["rooms", roomId, "messages"] as const,
    mentionSearch: (roomId: string, q: string) => ["rooms", roomId, "mention-search", q] as const,
  },
  people: {
    search: (search: string) => ["people", "search", search] as const,
  },
  messages: {
    detail: (messageId: string) => ["messages", messageId] as const,
    older: (roomId: string, messageId: string) => ["messages", roomId, messageId, "older"] as const,
    newer: (roomId: string, messageId: string) => ["messages", roomId, messageId, "newer"] as const,
    replies: (messageId: string) => ["messages", messageId, "replies"] as const,
  },
} as const;
