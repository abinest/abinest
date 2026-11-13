import { type ErrorCode, type ProblemDetail, problemDetailSchema } from "@abinest/contracts";
import { AxiosError } from "axios";

/** Non-domain outcomes we still want to surface with a stable key. */
export type NormalizedErrorCode = ErrorCode | "network" | "unknown";

export interface NormalizedError {
  /** Stable key for i18n lookup (`errors.<code>`). */
  code: NormalizedErrorCode;
  /** The parsed RFC 7807 body, when the server returned one. */
  problem?: ProblemDetail;
  status?: number;
}

/**
 * Turns any thrown value into a stable, translatable error shape by parsing the
 * shared RFC 7807 `problem+json` contract. Never exposes raw server strings.
 */
export function normalizeError(error: unknown): NormalizedError {
  if (error instanceof AxiosError) {
    if (!error.response) {
      return { code: "network" };
    }

    const parsed = problemDetailSchema.safeParse(error.response.data);
    if (parsed.success) {
      return { code: parsed.data.code, problem: parsed.data, status: parsed.data.status };
    }

    return { code: "unknown", status: error.response.status };
  }

  return { code: "unknown" };
}
