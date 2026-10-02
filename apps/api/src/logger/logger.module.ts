import { randomUUID } from "node:crypto";
import { type IncomingMessage, type ServerResponse } from "node:http";

import { TRACE_ID_HEADER } from "@app/contracts";
import { createPinoOptions, LOG_FIELD_USER_ID } from "@app/logger";
import { Module } from "@nestjs/common";
import { LoggerModule, type Params } from "nestjs-pino";
import { type Level } from "pino";

import { AppConfigService } from "../config/app-config.service";

/** Server-side fault threshold — logged at `error`. */
const SERVER_ERROR_STATUS = 500;
/** Client-error threshold — logged at `warn`. */
const CLIENT_ERROR_STATUS = 400;

/** Paths excluded from automatic HTTP request logging (probes, noise). */
const IGNORED_PATHS = new Set([
  "/api/health",
  "/api/health/live",
  "/api/health/ready",
  "/favicon.ico",
]);

/**
 * Wires Pino as the app-wide logger via `nestjs-pino`. Every request gets a
 * correlation id (reused from `x-request-id` or minted) surfaced on both the log
 * lines and the response header, plus user id once the caller is known —
 * so a single trace can be followed across all logs of one request.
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
          customLogLevel,
          autoLogging: { ignore: (req) => shouldIgnore(req) },
          customSuccessMessage: () => "request completed",
          customErrorMessage: () => "request failed",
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

  return props;
}

/** 5xx → error, 4xx → warn, otherwise info. */
function customLogLevel(_req: IncomingMessage, res: ServerResponse, err?: Error): Level {
  if (err || res.statusCode >= SERVER_ERROR_STATUS) {
    return "error";
  }
  if (res.statusCode >= CLIENT_ERROR_STATUS) {
    return "warn";
  }
  return "info";
}

function shouldIgnore(req: IncomingMessage): boolean {
  const url = req.url?.split("?")[0];
  return url !== undefined && IGNORED_PATHS.has(url);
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
