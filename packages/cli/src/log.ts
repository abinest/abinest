import { createLogger } from "@abinest/logger";

export interface BundlerLogger {
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

export const silentBundlerLogger: BundlerLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

type PinoLogger = ReturnType<typeof createLogger>;

export function wrapPino(logger: PinoLogger): BundlerLogger {
  return {
    info(message, fields) {
      if (fields) {
        logger.info(fields, message);
        return;
      }
      logger.info(message);
    },
    warn(message, fields) {
      if (fields) {
        logger.warn(fields, message);
        return;
      }
      logger.warn(message);
    },
    error(message, fields) {
      if (fields) {
        logger.error(fields, message);
        return;
      }
      logger.error(message);
    },
  };
}

/** Developer CLI logger: colorized pino-pretty on stderr. */
export function createBundlerLogger(): BundlerLogger {
  return wrapPino(
    createLogger({
      name: "abinest",
      pretty: true,
      prettyDestination: 2,
      prettyIgnore: "pid,hostname,service,env",
      level: "info",
    }),
  );
}
