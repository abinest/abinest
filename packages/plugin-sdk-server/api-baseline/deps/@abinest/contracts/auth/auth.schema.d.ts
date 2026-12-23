import { z } from "zod";
/**
 * Auth request/response contracts shared between the API and clients.
 *
 * Zod-first: schemas are the single source of truth; the API wraps them with
 * `createZodDto` and the frontend reuses them for form validation and typing.
 * Server-only shapes (request metadata) intentionally stay in the API.
 */
export declare const loginSchema: z.ZodObject<{
    email: z.ZodEmail;
    password: z.ZodString;
}, z.core.$strip>;
export type LoginInput = z.infer<typeof loginSchema>;
export declare const registerSchema: z.ZodObject<{
    email: z.ZodEmail;
    password: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    joinToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type RegisterInput = z.infer<typeof registerSchema>;
/** Self-serve profile name update (`name` required; null clears). */
export declare const updateProfileSchema: z.ZodObject<{
    name: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
/** Change password; other sessions are revoked server-side from the sid cookie. */
export declare const changePasswordSchema: z.ZodObject<{
    currentPassword: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export declare const EMAIL_CODE_LENGTH = 6;
export declare const emailCodeSchema: z.ZodString;
export declare const confirmEmailVerificationSchema: z.ZodObject<{
    code: z.ZodString;
}, z.core.$strip>;
export type ConfirmEmailVerificationInput = z.infer<typeof confirmEmailVerificationSchema>;
export declare const requestPasswordResetSchema: z.ZodObject<{
    email: z.ZodEmail;
}, z.core.$strip>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export declare const confirmPasswordResetSchema: z.ZodObject<{
    email: z.ZodEmail;
    code: z.ZodString;
    newPassword: z.ZodString;
}, z.core.$strip>;
export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;
/** Avatar sizes produced and served for the profile-owned avatar. */
export declare const avatarSizeSchema: z.ZodEnum<{
    thumb: "thumb";
    sm: "sm";
}>;
export type AvatarSize = z.infer<typeof avatarSizeSchema>;
export declare const avatarSizeQuerySchema: z.ZodObject<{
    size: z.ZodEnum<{
        thumb: "thumb";
        sm: "sm";
    }>;
}, z.core.$strip>;
export type AvatarSizeQuery = z.infer<typeof avatarSizeQuerySchema>;
/** MIME types accepted for avatar upload. */
export declare const AVATAR_ALLOWED_MIME_TYPES: readonly ["image/jpeg", "image/png", "image/gif", "image/webp"];
export type AvatarAllowedMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number];
/** Max avatar upload size in bytes (5 MiB). */
export declare const AVATAR_MAX_BYTE_SIZE = 5242880;
/**
 * Platform-level role on the User.
 * `ADMIN` = platform operator; `USER` = regular account.
 */
export declare const userRoleSchema: z.ZodEnum<{
    USER: "USER";
    ADMIN: "ADMIN";
}>;
export type UserRole = z.infer<typeof userRoleSchema>;
/** Authenticated caller identity, resolved from the server session. */
export declare const authUserSchema: z.ZodObject<{
    userId: z.ZodString;
    email: z.ZodEmail;
    role: z.ZodEnum<{
        USER: "USER";
        ADMIN: "ADMIN";
    }>;
}, z.core.$strip>;
export type AuthUser = z.infer<typeof authUserSchema>;
/** User as exposed to clients (secrets like the password hash are stripped). */
export declare const publicUserSchema: z.ZodObject<{
    id: z.ZodString;
    email: z.ZodEmail;
    name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    role: z.ZodEnum<{
        USER: "USER";
        ADMIN: "ADMIN";
    }>;
    emailVerified: z.ZodOptional<z.ZodBoolean>;
    emailVerificationPending: z.ZodOptional<z.ZodBoolean>;
    avatarUpdatedAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>>;
    availability: z.ZodOptional<z.ZodEnum<{
        AVAILABLE: "AVAILABLE";
        AWAY: "AWAY";
        BUSY: "BUSY";
        DO_NOT_DISTURB: "DO_NOT_DISTURB";
        INVISIBLE: "INVISIBLE";
    }>>;
    passwordExpiresAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>>;
    createdAt: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    updatedAt: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
}, z.core.$strip>;
export type PublicUser = z.infer<typeof publicUserSchema>;
/** Successful login/register payload: public user only (credentials are cookies). */
export declare const authSessionSchema: z.ZodObject<{
    user: z.ZodObject<{
        id: z.ZodString;
        email: z.ZodEmail;
        name: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        role: z.ZodEnum<{
            USER: "USER";
            ADMIN: "ADMIN";
        }>;
        emailVerified: z.ZodOptional<z.ZodBoolean>;
        emailVerificationPending: z.ZodOptional<z.ZodBoolean>;
        avatarUpdatedAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>>;
        availability: z.ZodOptional<z.ZodEnum<{
            AVAILABLE: "AVAILABLE";
            AWAY: "AWAY";
            BUSY: "BUSY";
            DO_NOT_DISTURB: "DO_NOT_DISTURB";
            INVISIBLE: "INVISIBLE";
        }>>;
        passwordExpiresAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>>;
        createdAt: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
        updatedAt: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodDate]>>;
    }, z.core.$strip>;
}, z.core.$strip>;
export type AuthSession = z.infer<typeof authSessionSchema>;
