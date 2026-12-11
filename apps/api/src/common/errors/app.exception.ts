import { defaultStatusForCode, type ErrorCode, type FieldError } from "@abinest/contracts";
import { HttpException, type HttpStatus } from "@nestjs/common";

export interface AppExceptionOptions {
  /** Overrides the code's conventional HTTP status. */
  status?: HttpStatus | number;
  /** Human-readable, client-safe explanation for `problem.detail`. */
  detail?: string;
  /** Field-level validation errors, surfaced as `problem.errors`. */
  errors?: FieldError[];
  /** The plugin's own error code, surfaced as `problem.pluginCode` with `PLUGIN_REJECTED`. */
  pluginCode?: string;
  /** Sent as the `Retry-After` header. */
  retryAfterSeconds?: number;
  /** Original error, kept for server-side logging (never sent to the client). */
  cause?: unknown;
}

/**
 * The single domain exception type. Always throw this (or a Nest `HttpException`
 * subclass) instead of raw `Error` / strings, so the global filter can render a
 * consistent RFC 7807 response with a shared `ErrorCode` from `@abinest/contracts`.
 *
 * @example
 * throw new AppException(ErrorCode.USER_NOT_FOUND);
 * throw new AppException(ErrorCode.AUTH_INVALID_CREDENTIALS, { detail: "..." });
 */
export class AppException extends HttpException {
  readonly code: ErrorCode;
  readonly detailMessage?: string;
  readonly fieldErrors?: FieldError[];
  readonly pluginCode?: string;
  readonly retryAfterSeconds?: number;

  constructor(code: ErrorCode, options: AppExceptionOptions = {}) {
    const status = options.status ?? defaultStatusForCode(code);
    super(options.detail ?? code, status, { cause: options.cause });

    this.code = code;
    this.detailMessage = options.detail;
    this.fieldErrors = options.errors;
    this.pluginCode = options.pluginCode;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}
