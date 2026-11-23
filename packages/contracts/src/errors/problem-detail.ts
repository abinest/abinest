import { z } from "zod";

import { errorCodeSchema } from "./error-code";

/** Media type mandated by RFC 7807 for problem responses. */
export const PROBLEM_JSON_CONTENT_TYPE = "application/problem+json";

/** Header used to correlate a request with its logs/trace. */
export const TRACE_ID_HEADER = "x-request-id";

/** A single field-level validation failure (RFC 7807 extension member). */
export const fieldErrorSchema = z.object({
  /** Dot-path to the offending field, e.g. `address.zip`. */
  path: z.string(),
  message: z.string(),
});

export type FieldError = z.infer<typeof fieldErrorSchema>;

/**
 * RFC 7807 `application/problem+json` payload.
 *
 * `code` and `traceId` are our required extension members: `code` is the stable
 * machine-readable contract, `traceId` correlates the response with server logs.
 */
export const problemDetailSchema = z.object({
  /** URI reference identifying the problem type. */
  type: z.string(),
  /** Short, human-readable summary of the problem type. */
  title: z.string(),
  /** HTTP status code, duplicated in the body per RFC 7807. */
  status: z.number().int(),
  /** Human-readable explanation specific to this occurrence. */
  detail: z.string().optional(),
  /** Stable, machine-readable error code shared with clients. */
  code: errorCodeSchema,
  /** Correlation id, also returned via the `x-request-id` header. */
  traceId: z.string(),
  /** URI reference for the specific occurrence (the request path). */
  instance: z.string().optional(),
  /** Present for validation failures. */
  errors: z.array(fieldErrorSchema).optional(),
  /**
   * The plugin's own code, present only with `PLUGIN_REJECTED`. Plugin codes stay out of
   * `code` so the shared enum remains closed.
   */
  pluginCode: z.string().optional(),
});

export type ProblemDetail = z.infer<typeof problemDetailSchema>;
