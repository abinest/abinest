import { z } from "zod";

/** Persisted user-chosen availability (never includes OFFLINE). */
export const userAvailabilitySchema = z.enum([
  "AVAILABLE",
  "AWAY",
  "BUSY",
  "DO_NOT_DISTURB",
  "INVISIBLE",
]);

export type UserAvailability = z.infer<typeof userAvailabilitySchema>;

/** Public status watchers may observe (never includes INVISIBLE). */
export const displayedPresenceSchema = z.enum([
  "AVAILABLE",
  "AWAY",
  "BUSY",
  "DO_NOT_DISTURB",
  "OFFLINE",
]);

export type DisplayedPresence = z.infer<typeof displayedPresenceSchema>;

/** Body for `PATCH /auth/me/status`. */
export const updateAvailabilitySchema = z
  .object({
    availability: userAvailabilitySchema,
  })
  .strict();

export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;

const PRESENCE_WATCH_MAX = 200;

/** Replace the caller's presence watch set (max 200 unique ids). */
export const presenceWatchSchema = z
  .object({
    userIds: z.array(z.string().min(1)).max(PRESENCE_WATCH_MAX),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.userIds).size !== value.userIds.length) {
      ctx.addIssue({
        code: "custom",
        path: ["userIds"],
        message: "userIds must be unique.",
      });
    }
  });

export type PresenceWatchInput = z.infer<typeof presenceWatchSchema>;

export const presenceWatchAckSchema = z
  .object({
    statuses: z.record(z.string(), displayedPresenceSchema),
  })
  .strict();

export type PresenceWatchAck = z.infer<typeof presenceWatchAckSchema>;

export const presenceWatchErrorSchema = z
  .object({
    code: z.literal("VALIDATION_FAILED"),
  })
  .strict();

export type PresenceWatchError = z.infer<typeof presenceWatchErrorSchema>;

/** Fan-out to watchers: computed public status only. */
export const presenceUpdatedEventSchema = z.object({
  type: z.literal("presence.updated"),
  userId: z.string().min(1),
  status: displayedPresenceSchema,
});

export type PresenceUpdatedEvent = z.infer<typeof presenceUpdatedEventSchema>;

/** Personal channel: raw preference including INVISIBLE. */
export const presenceSelfUpdatedEventSchema = z.object({
  type: z.literal("presence.self.updated"),
  availability: userAvailabilitySchema,
});

export type PresenceSelfUpdatedEvent = z.infer<typeof presenceSelfUpdatedEventSchema>;

export const PRESENCE_WATCH_MAX_IDS = PRESENCE_WATCH_MAX;
