import pino, { type Logger } from "pino";

import { createPinoOptions, type CreatePinoOptionsInput } from "./logger.options";

/** Builds a Pino logger from the shared options (JSON in prod, pretty in dev). */
export function createLogger(input: CreatePinoOptionsInput): Logger {
  return pino(createPinoOptions(input));
}
