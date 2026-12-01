import { z } from "zod";

import { membershipRoleSchema } from "./project.schema";

/** How long a join token stays usable, measured from creation. */
export const joinTokenDurationSchema = z.enum(["unlimited", "30d", "7d", "1d", "1h"]);

export type JoinTokenDuration = z.infer<typeof joinTokenDurationSchema>;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const JOIN_TOKEN_DURATION_MS: Readonly<Record<JoinTokenDuration, number | null>> = {
  unlimited: null,
  "30d": 30 * DAY_MS,
  "7d": 7 * DAY_MS,
  "1d": DAY_MS,
  "1h": HOUR_MS,
};

export function isJoinTokenDurationAllowed(
  duration: JoinTokenDuration,
  max: JoinTokenDuration,
): boolean {
  const lengthOf = (value: JoinTokenDuration) => JOIN_TOKEN_DURATION_MS[value] ?? Infinity;
  return lengthOf(duration) <= lengthOf(max);
}

export function allowedJoinTokenDurations(max: JoinTokenDuration): JoinTokenDuration[] {
  return joinTokenDurationSchema.options.filter((duration) =>
    isJoinTokenDurationAllowed(duration, max),
  );
}

export const createJoinTokenSchema = z
  .object({
    duration: joinTokenDurationSchema,
  })
  .strict();

export type CreateJoinTokenInput = z.infer<typeof createJoinTokenSchema>;

export const joinTokenStatusSchema = z.enum(["active", "expired", "revoked"]);

export type JoinTokenStatus = z.infer<typeof joinTokenStatusSchema>;

export const joinTokenSchema = z.object({
  id: z.string(),
  token: z.string(),
  expiresAt: z.string().datetime().nullable(),
  status: joinTokenStatusSchema,
  createdAt: z.string().datetime(),
});

export type JoinToken = z.infer<typeof joinTokenSchema>;

export const joinTokenListSchema = z.object({
  data: z.array(joinTokenSchema),
});

export type JoinTokenList = z.infer<typeof joinTokenListSchema>;

export const projectMemberSchema = z
  .object({
    userId: z.string(),
    email: z.string(),
    name: z.string().nullable(),
    role: membershipRoleSchema,
  })
  .strict();

export type ProjectMember = z.infer<typeof projectMemberSchema>;

export const projectMemberListSchema = z.object({
  data: z.array(projectMemberSchema),
});

export type ProjectMemberList = z.infer<typeof projectMemberListSchema>;

export const joinTokenPreviewSchema = z.object({
  projectName: z.string(),
});

export type JoinTokenPreview = z.infer<typeof joinTokenPreviewSchema>;
