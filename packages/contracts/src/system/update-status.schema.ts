import { z } from "zod";

/** A released `X.Y.Z` version: no `v` prefix, no leading zeros, no prerelease or build suffix. */
export const stableVersionSchema = z
  .string()
  .regex(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, "must be a stable X.Y.Z version");

export type StableVersion = z.infer<typeof stableVersionSchema>;

export const updateStatusKindSchema = z.enum(["available", "current", "unknown"]);

export type UpdateStatusKind = z.infer<typeof updateStatusKindSchema>;

/**
 * `GET /system/update`. `current` may carry a prerelease suffix (snapshot builds), so it is not a
 * `stableVersionSchema`. The release fields are null until a release has been read.
 */
export const updateStatusSchema = z
  .object({
    status: updateStatusKindSchema,
    current: z.string().min(1),
    latest: stableVersionSchema.nullable(),
    releaseUrl: z.url().nullable(),
    checkedAt: z.string().datetime().nullable(),
  })
  .strict();

export type UpdateStatus = z.infer<typeof updateStatusSchema>;
