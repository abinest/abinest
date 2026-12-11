import { randomUUID } from "node:crypto";

import {
  codeForStatus,
  ErrorCode,
  type FieldError,
  PROBLEM_JSON_CONTENT_TYPE,
  type ProblemDetail,
  TRACE_ID_HEADER,
} from "@abinest/contracts";
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  PayloadTooLargeException,
} from "@nestjs/common";
import { type Request, type Response } from "express";
import { ZodValidationException } from "nestjs-zod";

import { AppException } from "../errors/app.exception";

/**
 * Global exception filter: the single place where every thrown error becomes an
 * HTTP response. Guarantees a consistent RFC 7807 `application/problem+json`
 * body, a stable `code`, and a `traceId` that ties the response to server logs.
 *
 * Controllers/services must NOT build error responses themselves.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const traceId = resolveTraceId(request);
    const problem = this.toProblem(exception, request, traceId);

    this.logException(exception, problem);

    response.setHeader(TRACE_ID_HEADER, traceId);
    if (exception instanceof AppException && exception.retryAfterSeconds !== undefined) {
      response.setHeader("Retry-After", Math.max(1, Math.ceil(exception.retryAfterSeconds)));
    }
    response.status(problem.status).type(PROBLEM_JSON_CONTENT_TYPE).json(problem);
  }

  private toProblem(exception: unknown, request: Request, traceId: string): ProblemDetail {
    const instance = request.originalUrl;

    if (exception instanceof ZodValidationException) {
      return {
        type: problemType(ErrorCode.VALIDATION_FAILED),
        title: titleForStatus(HttpStatus.UNPROCESSABLE_ENTITY),
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: ErrorCode.VALIDATION_FAILED,
        detail: "One or more fields failed validation.",
        traceId,
        instance,
        errors: extractFieldErrors(exception.getZodError()),
      };
    }

    // Nest turns multer's file size error into this exception before any filter sees it.
    if (exception instanceof PayloadTooLargeException && isMultipart(request)) {
      return {
        type: problemType(ErrorCode.FILE_TOO_LARGE),
        title: titleForStatus(HttpStatus.UNPROCESSABLE_ENTITY),
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: ErrorCode.FILE_TOO_LARGE,
        detail: "File exceeds the maximum upload size.",
        traceId,
        instance,
      };
    }

    if (exception instanceof AppException) {
      const status = exception.getStatus();
      return {
        type: problemType(exception.code),
        title: titleForStatus(status),
        status,
        code: exception.code,
        detail: exception.detailMessage ?? messageFromHttpException(exception),
        traceId,
        instance,
        ...(exception.fieldErrors ? { errors: exception.fieldErrors } : {}),
        ...(exception.pluginCode ? { pluginCode: exception.pluginCode } : {}),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = codeForStatus(status);
      return {
        type: problemType(code),
        title: titleForStatus(status),
        status,
        code,
        detail: messageFromHttpException(exception),
        traceId,
        instance,
      };
    }

    // Unknown/unhandled error: never leak internals to the client.
    return {
      type: problemType(ErrorCode.INTERNAL_ERROR),
      title: titleForStatus(HttpStatus.INTERNAL_SERVER_ERROR),
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ErrorCode.INTERNAL_ERROR,
      detail: "An unexpected error occurred.",
      traceId,
      instance,
    };
  }

  private logException(exception: unknown, problem: ProblemDetail): void {
    const line = `${problem.code} | ${problem.instance ?? ""} | ${problem.detail}`;

    // 5xx are real faults → log with stack. 4xx are expected → keep them quiet.
    if (problem.status >= SERVER_ERROR_STATUS) {
      const stack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(line, stack);
    } else {
      this.logger.debug(line);
    }
  }
}

/** Lowest status considered a server-side fault. */
const SERVER_ERROR_STATUS = 500;

function isMultipart(request: Request): boolean {
  return request.headers["content-type"]?.toLowerCase().startsWith("multipart/form-data") ?? false;
}

/**
 * Reuses the request's correlation id so error responses line up with the access
 * log. Prefers the id assigned by pino-http (`req.id`), then an inbound
 * `x-request-id`, and only mints one as a last resort.
 */
function resolveTraceId(request: Request): string {
  const reqId = (request as { id?: unknown }).id;
  if (typeof reqId === "string" && reqId.trim()) {
    return reqId;
  }

  const header = request.headers[TRACE_ID_HEADER];
  const inbound = Array.isArray(header) ? header[0] : header;
  const trimmed = inbound?.trim();
  if (trimmed) {
    return trimmed;
  }

  return randomUUID();
}

function problemType(code: ErrorCode): string {
  return `urn:problem:${code.toLowerCase()}`;
}

/** Extracts a client-safe message from a Nest `HttpException` response body. */
function messageFromHttpException(exception: HttpException): string {
  const body = exception.getResponse();

  if (typeof body === "string") {
    return body;
  }

  if ("message" in body) {
    const message = body.message;
    if (typeof message === "string") {
      return message;
    }
    if (Array.isArray(message)) {
      return message.filter((item): item is string => typeof item === "string").join(", ");
    }
  }

  return exception.message;
}

interface ZodLikeIssue {
  path?: (string | number)[];
  message?: unknown;
}

interface ZodLikeError {
  issues?: ZodLikeIssue[];
}

/** Flattens a ZodError into stable field-level errors. */
function extractFieldErrors(zodError: unknown): FieldError[] {
  const issues = (zodError as ZodLikeError | null)?.issues;
  if (!Array.isArray(issues)) {
    return [];
  }

  return issues.map((issue) => ({
    path: Array.isArray(issue.path) ? issue.path.join(".") : "",
    message: typeof issue.message === "string" ? issue.message : "Invalid value",
  }));
}

const STATUS_TITLES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: "Bad Request",
  [HttpStatus.UNAUTHORIZED]: "Unauthorized",
  [HttpStatus.FORBIDDEN]: "Forbidden",
  [HttpStatus.NOT_FOUND]: "Not Found",
  [HttpStatus.CONFLICT]: "Conflict",
  [HttpStatus.UNPROCESSABLE_ENTITY]: "Unprocessable Entity",
  [HttpStatus.TOO_MANY_REQUESTS]: "Too Many Requests",
  [HttpStatus.INTERNAL_SERVER_ERROR]: "Internal Server Error",
};

function titleForStatus(status: number): string {
  const title = STATUS_TITLES[status];
  if (title) {
    return title;
  }
  return status >= SERVER_ERROR_STATUS ? "Server Error" : "Error";
}
