import { z } from "zod";

import { membershipRoleSchema } from "./project.schema";

/** How long a join token stays usable, measured from creation. */
export const joinTokenDurationSchema = z.enum(["unlimited", "30d", "7d", "1d", "1h"]);

export type JoinTokenDuration = z.infer<typeof joinTokenDurationSchema>;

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
