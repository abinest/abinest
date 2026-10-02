/**
 * Secret redaction defaults applied to every log line. These paths cover the
 * usual places credentials leak into logs (auth headers, cookies, password and
 * token fields on request/response bodies and serialized entities).
 *
 * Paths that don't exist on a given log object are ignored by Pino, so this list
 * can safely stay broad.
 */

/** Replacement written in place of a redacted value. */
export const REDACT_CENSOR = "[Redacted]";

/** Baseline redaction paths merged with any per-app additions. */
export const DEFAULT_REDACT_PATHS: readonly string[] = [
  // HTTP transport (pino-http req/res serializers)
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  "req.body.password",
  "req.body.currentPassword",
  "req.body.newPassword",
  "req.body.token",
  "req.body.refreshToken",
  "req.body.accessToken",

  // Any nested object carrying these keys (entities, DTOs, error payloads)
  "password",
  "passwordHash",
  "token",
  "refreshToken",
  "accessToken",
  "*.password",
  "*.passwordHash",
  "*.token",
  "*.refreshToken",
  "*.accessToken",
];
