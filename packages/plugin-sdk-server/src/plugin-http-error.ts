export const PLUGIN_HTTP_ERROR_STATUSES = [400, 403, 404, 409, 422] as const;

export type PluginHttpErrorStatus = (typeof PLUGIN_HTTP_ERROR_STATUSES)[number];

const PLUGIN_ERROR_CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,63}$/;

// A global-registry symbol, so a plugin bundling its own SDK copy and the host still agree
// on the brand; `instanceof` would fail across copies and across the worker boundary.
const BRAND = Symbol.for("abinest.plugin-http-error");

/** A deliberate rejection from a plugin route; the host maps it to `PLUGIN_REJECTED` + `pluginCode`. */
export class PluginHttpError extends Error {
  readonly [BRAND] = true;
  readonly status: PluginHttpErrorStatus;
  readonly code: string;

  constructor(status: PluginHttpErrorStatus, code: string, message?: string) {
    if (!(PLUGIN_HTTP_ERROR_STATUSES as readonly number[]).includes(status)) {
      throw new RangeError(
        `PluginHttpError status must be one of ${PLUGIN_HTTP_ERROR_STATUSES.join(", ")}`,
      );
    }
    if (!PLUGIN_ERROR_CODE_PATTERN.test(code)) {
      throw new RangeError("PluginHttpError code must match ^[A-Z][A-Z0-9_]{0,63}$");
    }
    super(message ?? code);
    this.name = "PluginHttpError";
    this.status = status;
    this.code = code;
  }
}

/** Brand check that holds for errors from another SDK copy or rebuilt from a worker message. */
export function isPluginHttpError(value: unknown): value is PluginHttpError {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as { [BRAND]?: unknown; status?: unknown; code?: unknown };
  return (
    candidate[BRAND] === true &&
    typeof candidate.status === "number" &&
    (PLUGIN_HTTP_ERROR_STATUSES as readonly number[]).includes(candidate.status) &&
    typeof candidate.code === "string" &&
    PLUGIN_ERROR_CODE_PATTERN.test(candidate.code)
  );
}
