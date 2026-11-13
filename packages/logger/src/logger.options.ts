import { stdTimeFunctions, type LoggerOptions } from "pino";

import { DEFAULT_REDACT_PATHS, REDACT_CENSOR } from "./redact";

/**
 * Field names used to correlate log lines with a request and its user.
 * Apps attach these (e.g. via pino-http `customProps`) so a single trace can be
 * filtered across every log emitted while handling one request.
 */
export const LOG_FIELD_USER_ID = "userId";
export const LOG_FIELD_TRACE_ID = "traceId";

export interface CreatePinoOptionsInput {
  /** App/service name attached to every line as `service`. */
  name: string;
  /** Minimum level to emit; defaults to `info` in production, `debug` otherwise. */
  level?: string;
  /** Deployment environment, recorded as `env` and driving defaults. */
  environment?: string;
  /** Human-readable, colorized output for local dev (never enable in prod). */
  pretty?: boolean;
  /** pino-pretty destination (fd or path). Defaults to stdout. */
  prettyDestination?: number | string;
  /** Comma-separated fields pino-pretty should omit. Defaults to pid,hostname. */
  prettyIgnore?: string;
  /** Extra redaction paths merged with {@link DEFAULT_REDACT_PATHS}. */
  redact?: readonly string[];
}

/**
 * Builds the shared Pino configuration: structured JSON by default, optional
 * pretty output for dev, ISO timestamps, string level labels and baseline secret
 * redaction. Framework-agnostic so every app (API, workers, ...) logs alike.
 */
export function createPinoOptions(input: CreatePinoOptionsInput): LoggerOptions {
  const {
    name,
    level,
    environment,
    pretty = false,
    prettyDestination,
    prettyIgnore,
    redact = [],
  } = input;

  const options: LoggerOptions = {
    level: level ?? (environment === "production" ? "info" : "debug"),
    base: { service: name, ...(environment ? { env: environment } : {}) },
    timestamp: stdTimeFunctions.isoTime,
    formatters: {
      // Emit the level as its label ("info") instead of the numeric value.
      level(label) {
        return { level: label };
      },
    },
    redact: {
      paths: [...DEFAULT_REDACT_PATHS, ...redact],
      censor: REDACT_CENSOR,
    },
  };

  if (pretty) {
    options.transport = {
      target: "pino-pretty",
      options: {
        colorize: true,
        translateTime: "SYS:HH:MM:ss.l",
        ignore: prettyIgnore ?? "pid,hostname",
        singleLine: false,
        ...(prettyDestination !== undefined ? { destination: prettyDestination } : {}),
      },
    };
  }

  return options;
}
