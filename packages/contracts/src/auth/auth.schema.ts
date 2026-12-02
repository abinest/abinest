import { z } from "zod";

import { userAvailabilitySchema } from "../presence/presence.schema";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password-policy.schema";

/**
 * Auth request/response contracts shared between the API and clients.
 *
 * Zod-first: schemas are the single source of truth; the API wraps them with
 * `createZodDto` and the frontend reuses them for form validation and typing.
 * Server-only shapes (request metadata) intentionally stay in the API.
 */

// --- Requests ---

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
  name: z.string().trim().min(1).max(120).optional(),
  joinToken: z.string().min(1).max(256).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/** Self-serve profile name update (`name` required; null clears). */
export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).nullable(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Change password; other sessions are revoked server-side from the sid cookie. */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const EMAIL_CODE_LENGTH = 6;

export const emailCodeSchema = z.string().length(EMAIL_CODE_LENGTH).regex(/^\d+$/);

export const confirmEmailVerificationSchema = z.object({
  code: emailCodeSchema,
});

export type ConfirmEmailVerificationInput = z.infer<typeof confirmEmailVerificationSchema>;

export const requestPasswordResetSchema = z.object({
  email: z.email(),
});

export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const confirmPasswordResetSchema = z.object({
  email: z.email(),
  code: emailCodeSchema,
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;

/** Avatar sizes produced and served for the profile-owned avatar. */
export const avatarSizeSchema = z.enum(["thumb", "sm"]);

export type AvatarSize = z.infer<typeof avatarSizeSchema>;

export const avatarSizeQuerySchema = z.object({
  size: avatarSizeSchema,
});

export type AvatarSizeQuery = z.infer<typeof avatarSizeQuerySchema>;

/** MIME types accepted for avatar upload. */
export const AVATAR_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

export type AvatarAllowedMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number];

/** Max avatar upload size in bytes (5 MiB). */
export const AVATAR_MAX_BYTE_SIZE = 5_242_880;

// --- Responses / identity ---

/**
 * Platform-level role on the User.
 * `ADMIN` = platform operator; `USER` = regular account.
 */
export const userRoleSchema = z.enum(["USER", "ADMIN"]);

export type UserRole = z.infer<typeof userRoleSchema>;

/** Authenticated caller identity, resolved from the server session. */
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
  /** Self only: true while an unverified user must enter an emailed code; omit on other-user DTOs. */
  emailVerificationPending: z.boolean().optional(),
  /** Null when the user has no avatar; ISO datetime or Date when set. */
  avatarUpdatedAt: z.union([z.string(), z.date()]).nullable().optional(),
  /** Raw preference for the authenticated self only; omit on other-user DTOs. */
  availability: userAvailabilitySchema.optional(),
  /** Self only: ISO datetime, null when passwords never expire; omit on other-user DTOs. */
  passwordExpiresAt: z.union([z.string(), z.date()]).nullable().optional(),
  createdAt: z.union([z.string(), z.date()]).optional(),
  updatedAt: z.union([z.string(), z.date()]).optional(),
});

export type PublicUser = z.infer<typeof publicUserSchema>;

/** Successful login/register payload: public user only (credentials are cookies). */
export const authSessionSchema = z.object({
  user: publicUserSchema,
});

export type AuthSession = z.infer<typeof authSessionSchema>;
