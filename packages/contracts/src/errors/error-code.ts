import { z } from "zod";

/**
 * Shared, stable error codes returned in every error response (`problem.code`).
 *
 * These are the contract between API and clients: the frontend maps codes to
 * i18n messages and typed handling, never parsing free-text `detail`.
 *
 * Zod-first: `errorCodeSchema` is the single source of truth; the `ErrorCode`
 * value object and type are both derived from it.
 */
export const errorCodeSchema = z.enum([
  // Generic / transport-level
  "INTERNAL_ERROR",
  "VALIDATION_FAILED",
  "BAD_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",

  // Auth domain
  "AUTH_INVALID_CREDENTIALS",
  "AUTH_EMAIL_IN_USE",
  "AUTH_INVALID_REFRESH_TOKEN",
  "AUTH_REFRESH_TOKEN_REUSED",
  "AUTH_REFRESH_TOKEN_EXPIRED",
  "AUTH_UNAUTHENTICATED",

  // User domain
  "USER_NOT_FOUND",
  "USER_LAST_ADMIN",
  "AUTH_INSUFFICIENT_ROLE",

  // Project domain
  "PROJECT_NOT_FOUND",
  "PROJECT_INSUFFICIENT_ROLE",
  "PROJECT_LAST_ADMIN",
  "PROJECT_ADMIN_NOT_REMOVABLE",
  "MEMBERSHIP_NOT_FOUND",
  "JOIN_TOKEN_NOT_FOUND",
  "JOIN_TOKEN_INACTIVE",

  // Workspace / room / message domain
  "WORKSPACE_NOT_FOUND",
  "ROOM_NOT_FOUND",
  "MESSAGE_NOT_FOUND",
  "ROOM_KIND_INVALID",
  "ROOM_PARTICIPANT_EXISTS",
  "ROOM_PARTICIPANT_NOT_FOUND",
  "ROOM_LEFT",
  "ROOM_NOT_LEFT",
  "ROOM_ARCHIVED",
  "ROOM_NOT_ARCHIVED",
  "MENTION_INVALID",
  "COMMAND_INVALID",
  "EMBED_INVALID",
  "EMBED_NOT_FOUND",

  // Call domain
  "CALLS_DISABLED",
  "CALL_NOT_FOUND",
  "CALL_IN_PROGRESS",
  "CALL_BUSY",
  "CALL_NOT_RINGING",
  "CALL_NOT_JOINED",

  // File domain
  "FILE_NOT_FOUND",
  "FILE_IN_USE",

  // Profile / avatar domain
  "AVATAR_NOT_FOUND",

  // Image process domain
  "IMAGE_PROCESS_FAILED",

  // Storage domain
  "STORAGE_OBJECT_NOT_FOUND",
  "STORAGE_OPERATION_FAILED",

  // Mail domain
  "MAIL_SEND_FAILED",
  "MAIL_TEMPLATE_NOT_FOUND",
  "MAIL_DISABLED",

  // System settings domain
  "SETTINGS_SECRET_KEY_MISSING",

  // Notification domain
  "NOTIFICATION_NOT_FOUND",
  "NOTIFICATION_CHANNEL_FAILED",
  "NOTIFICATION_QUEUE_FAILED",

  // Plugin domain
  "PLUGIN_NOT_FOUND",
  "PLUGIN_TIMEOUT",
  "PLUGIN_NOT_IN_REGISTRY",
  "PLUGIN_ALREADY_INSTALLED",
  "PLUGIN_INCOMPATIBLE",
  "PLUGIN_DOWNLOAD_FAILED",
  "PLUGIN_ARCHIVE_INVALID",
  "PLUGIN_REGISTRY_UNAVAILABLE",
  "PLUGIN_NOT_MANAGED",
  "PLUGIN_BUSY",
  "PLUGIN_UP_TO_DATE",
  "PLUGIN_UPDATE_FAILED",
  "PLUGIN_REJECTED",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

/** Value accessor, e.g. `ErrorCode.USER_NOT_FOUND`. */
export const ErrorCode = errorCodeSchema.enum;

/** Lowest status considered a server-side fault. */
const SERVER_ERROR_STATUS = 500;

/** Default HTTP status used when a code is thrown without an explicit one. */
const DEFAULT_STATUS_BY_CODE: Record<ErrorCode, number> = {
  INTERNAL_ERROR: 500,
  VALIDATION_FAILED: 422,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,

  AUTH_INVALID_CREDENTIALS: 401,
  AUTH_EMAIL_IN_USE: 409,
  AUTH_INVALID_REFRESH_TOKEN: 401,
  AUTH_REFRESH_TOKEN_REUSED: 401,
  AUTH_REFRESH_TOKEN_EXPIRED: 401,
  AUTH_UNAUTHENTICATED: 401,

  USER_NOT_FOUND: 404,
  USER_LAST_ADMIN: 409,
  AUTH_INSUFFICIENT_ROLE: 403,

  PROJECT_NOT_FOUND: 404,
  PROJECT_INSUFFICIENT_ROLE: 403,
  PROJECT_LAST_ADMIN: 409,
  PROJECT_ADMIN_NOT_REMOVABLE: 409,
  MEMBERSHIP_NOT_FOUND: 404,
  JOIN_TOKEN_NOT_FOUND: 404,
  JOIN_TOKEN_INACTIVE: 409,

  WORKSPACE_NOT_FOUND: 404,
  ROOM_NOT_FOUND: 404,
  MESSAGE_NOT_FOUND: 404,
  ROOM_KIND_INVALID: 409,
  ROOM_PARTICIPANT_EXISTS: 409,
  ROOM_PARTICIPANT_NOT_FOUND: 404,
  ROOM_LEFT: 409,
  ROOM_NOT_LEFT: 409,
  ROOM_ARCHIVED: 409,
  ROOM_NOT_ARCHIVED: 409,
  MENTION_INVALID: 422,
  COMMAND_INVALID: 422,
  EMBED_INVALID: 422,
  EMBED_NOT_FOUND: 404,

  CALLS_DISABLED: 409,
  CALL_NOT_FOUND: 404,
  CALL_IN_PROGRESS: 409,
  CALL_BUSY: 409,
  CALL_NOT_RINGING: 409,
  CALL_NOT_JOINED: 409,

  FILE_NOT_FOUND: 404,
  FILE_IN_USE: 409,

  AVATAR_NOT_FOUND: 404,

  IMAGE_PROCESS_FAILED: 422,

  STORAGE_OBJECT_NOT_FOUND: 404,
  STORAGE_OPERATION_FAILED: 502,

  MAIL_SEND_FAILED: 502,
  MAIL_TEMPLATE_NOT_FOUND: 500,
  MAIL_DISABLED: 422,
  SETTINGS_SECRET_KEY_MISSING: 422,

  NOTIFICATION_NOT_FOUND: 404,
  NOTIFICATION_CHANNEL_FAILED: 502,
  NOTIFICATION_QUEUE_FAILED: 503,

  PLUGIN_NOT_FOUND: 404,
  PLUGIN_TIMEOUT: 504,
  PLUGIN_NOT_IN_REGISTRY: 404,
  PLUGIN_ALREADY_INSTALLED: 409,
  PLUGIN_INCOMPATIBLE: 422,
  PLUGIN_DOWNLOAD_FAILED: 502,
  PLUGIN_ARCHIVE_INVALID: 502,
  PLUGIN_REGISTRY_UNAVAILABLE: 503,
  PLUGIN_NOT_MANAGED: 409,
  PLUGIN_BUSY: 409,
  PLUGIN_UP_TO_DATE: 409,
  PLUGIN_UPDATE_FAILED: 500,
  PLUGIN_REJECTED: 400,
};

/** Resolves the conventional HTTP status for a given error code. */
export function defaultStatusForCode(code: ErrorCode): number {
  return DEFAULT_STATUS_BY_CODE[code];
}

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: ErrorCode.BAD_REQUEST,
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  422: ErrorCode.VALIDATION_FAILED,
  429: ErrorCode.RATE_LIMITED,
};

/**
 * Maps a bare HTTP status (e.g. from a framework-thrown error) to a generic
 * error code, so even non-domain errors carry a stable code.
 */
export function codeForStatus(status: number): ErrorCode {
  const mapped = CODE_BY_STATUS[status];
  if (mapped) {
    return mapped;
  }
  return status >= SERVER_ERROR_STATUS ? ErrorCode.INTERNAL_ERROR : ErrorCode.BAD_REQUEST;
}
