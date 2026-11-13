import { randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse } from "node:http";

import { TRACE_ID_HEADER } from "@abinest/contracts";
import { createPinoOptions, LOG_FIELD_TRACE_ID, LOG_FIELD_USER_ID } from "@abinest/logger";
import { Module } from "@nestjs/common";
import { LoggerModule, type Params } from "nestjs-pino";

import { AppConfigService } from "../config/app-config.service";

/**
 * Wires Pino as the app-wide logger via `nestjs-pino`. Every request gets a
 * correlation id (reused from `x-request-id` or minted) surfaced on both the log
 * lines and the response header, plus user id once the caller is known —
 * so a single trace can be followed across all logs of one request.
 *
 * Access logs stay off (`autoLogging: false`). 4xx/5xx are owned by
 * `AllExceptionsFilter` so a fault is not doubled with pino-http's synthetic
 * "failed with status code N" stack.
 */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): Params => ({
        pinoHttp: {
          ...createPinoOptions({
            name: "api",
            level: config.logLevel,
            environment: config.nodeEnv,
            pretty: !config.isProduction,
          }),
          genReqId,
          customProps,
          autoLogging: false,
          serializers: { req: serializeRequest, res: serializeResponse },
        },
      }),
    }),
  ],
})
export class LoggerAppModule {}

/** Reuses an inbound correlation id when present; otherwise mints one. */
function genReqId(req: IncomingMessage, res: ServerResponse): string {
  const inbound = headerValue(req.headers[TRACE_ID_HEADER])?.trim();
  const id = inbound && inbound.length > 0 ? inbound : randomUUID();
  res.setHeader(TRACE_ID_HEADER, id);
  return id;
}

/** Attaches user correlation once the caller is authenticated. */
function customProps(req: IncomingMessage): Record<string, string> {
  const user = (req as { user?: RequestUser }).user;
  const props: Record<string, string> = {};

  if (user?.userId) {
    props[LOG_FIELD_USER_ID] = user.userId;
  }

  if (req.id) {
    props[LOG_FIELD_TRACE_ID] = req.id as string;
  }
  return props;
}

/** Keeps request logs concise; headers are intentionally dropped to avoid leaks. */
function serializeRequest(req: {
  id?: unknown;
  method?: string;
  url?: string;
}): Record<string, unknown> {
  return { id: req.id, method: req.method, url: req.url };
}

function serializeResponse(res: { statusCode?: number }): Record<string, unknown> {
  return { statusCode: res.statusCode };
}

interface RequestUser {
  userId?: string;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
