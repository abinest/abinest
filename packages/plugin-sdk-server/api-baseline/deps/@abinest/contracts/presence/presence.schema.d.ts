import { z } from "zod";
/** Persisted user-chosen availability (never includes OFFLINE). */
export declare const userAvailabilitySchema: z.ZodEnum<{
    AVAILABLE: "AVAILABLE";
    AWAY: "AWAY";
    BUSY: "BUSY";
    DO_NOT_DISTURB: "DO_NOT_DISTURB";
    INVISIBLE: "INVISIBLE";
}>;
export type UserAvailability = z.infer<typeof userAvailabilitySchema>;
/** Public status watchers may observe (never includes INVISIBLE). */
export declare const displayedPresenceSchema: z.ZodEnum<{
    AVAILABLE: "AVAILABLE";
    AWAY: "AWAY";
    BUSY: "BUSY";
    DO_NOT_DISTURB: "DO_NOT_DISTURB";
    OFFLINE: "OFFLINE";
}>;
export type DisplayedPresence = z.infer<typeof displayedPresenceSchema>;
/** Body for `PATCH /auth/me/status`. */
export declare const updateAvailabilitySchema: z.ZodObject<{
    availability: z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        INVISIBLE: "INVISIBLE";
    }>;
}, z.core.$strict>;
export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
/** Replace the caller's presence watch set (max 200 unique ids). */
export declare const presenceWatchSchema: z.ZodObject<{
    userIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
export type PresenceWatchInput = z.infer<typeof presenceWatchSchema>;
export declare const presenceWatchAckSchema: z.ZodObject<{
    statuses: z.ZodRecord<z.ZodString, z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        OFFLINE: "OFFLINE";
    }>>;
}, z.core.$strict>;
export type PresenceWatchAck = z.infer<typeof presenceWatchAckSchema>;
export declare const presenceWatchErrorSchema: z.ZodObject<{
    code: z.ZodLiteral<"VALIDATION_FAILED">;
}, z.core.$strict>;
export type PresenceWatchError = z.infer<typeof presenceWatchErrorSchema>;
/** Fan-out to watchers: computed public status only. */
export declare const presenceUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"presence.updated">;
    userId: z.ZodString;
    status: z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        OFFLINE: "OFFLINE";
    }>;
}, z.core.$strip>;
export type PresenceUpdatedEvent = z.infer<typeof presenceUpdatedEventSchema>;
/** Personal channel: raw preference including INVISIBLE. */
export declare const presenceSelfUpdatedEventSchema: z.ZodObject<{
    type: z.ZodLiteral<"presence.self.updated">;
    availability: z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        INVISIBLE: "INVISIBLE";
    }>;
}, z.core.$strip>;
export type PresenceSelfUpdatedEvent = z.infer<typeof presenceSelfUpdatedEventSchema>;
export declare const PRESENCE_WATCH_MAX_IDS = 200;
