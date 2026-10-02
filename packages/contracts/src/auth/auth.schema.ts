import { z } from "zod";

/**
 * Auth request/response contracts shared between the API and clients.
 *
 * Zod-first: schemas are the single source of truth; the API wraps them with
 * `createZodDto` and the frontend reuses them for form validation and typing.
 * Server-only shapes (JWT payload, request metadata) intentionally stay in the API.
 */

// --- Requests ---

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(120).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export type RefreshInput = z.infer<typeof refreshSchema>;

// --- Responses / identity ---

/** Access + refresh token pair returned by auth endpoints. */
export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

export type AuthTokens = z.infer<typeof authTokensSchema>;

/**
 * Platform-level role on the User.
 * `ADMIN` = platform operator; `USER` = regular account.
 */
export const userRoleSchema = z.enum(["USER", "ADMIN"]);

export type UserRole = z.infer<typeof userRoleSchema>;

/** Authenticated caller identity, decoded from the access token. */
export const authUserSchema = z.object({
  userId: z.string(),
  email: z.email(),
  role: userRoleSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;

/** User as exposed to clients (secrets like the password hash are stripped). */
export const publicUserSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullish(),
  role: userRoleSchema,
  emailVerified: z.boolean().optional(),
  createdAt: z.union([z.string(), z.date()]).optional(),
  updatedAt: z.union([z.string(), z.date()]).optional(),
});

export type PublicUser = z.infer<typeof publicUserSchema>;

/** Successful login/register payload: user + tokens. */
export const authSessionSchema = authTokensSchema.extend({
  user: publicUserSchema,
});

export type AuthSession = z.infer<typeof authSessionSchema>;
