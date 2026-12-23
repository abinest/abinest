import { z } from "zod";
/** A released `X.Y.Z` version: no `v` prefix, no leading zeros, no prerelease or build suffix. */
export declare const stableVersionSchema: z.ZodString;
export type StableVersion = z.infer<typeof stableVersionSchema>;
export declare const updateStatusKindSchema: z.ZodEnum<{
    unknown: "unknown";
    available: "available";
    current: "current";
}>;
export type UpdateStatusKind = z.infer<typeof updateStatusKindSchema>;
/**
 * `GET /system/update`. `current` may carry a prerelease suffix (snapshot builds), so it is not a
 * `stableVersionSchema`. The release fields are null until a release has been read.
 */
export declare const updateStatusSchema: z.ZodObject<{
    status: z.ZodEnum<{
        unknown: "unknown";
        available: "available";
        current: "current";
    }>;
    current: z.ZodString;
    latest: z.ZodNullable<z.ZodString>;
    releaseUrl: z.ZodNullable<z.ZodURL>;
    checkedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
export type UpdateStatus = z.infer<typeof updateStatusSchema>;
