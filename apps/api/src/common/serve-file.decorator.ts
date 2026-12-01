import { type Readable } from "node:stream";

import { INLINE_MIME_TYPES } from "@abinest/contracts";
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  StreamableFile,
  UseInterceptors,
} from "@nestjs/common";
import { type Response } from "express";
import { map, type Observable } from "rxjs";

const INLINE = new Set<string>(INLINE_MIME_TYPES);

/** Served as plain text so a browser neither renders nor runs them on the panel's origin. */
const SCRIPTABLE = new Set([
  "text/html",
  "application/xhtml+xml",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "text/ecmascript",
  "application/ecmascript",
]);

export interface ServedFile {
  body: Readable;
  /** The stored type. */
  contentType: string;
  byteSize: number;
  cacheControl: string;
  /** Set for user files; adds `Content-Disposition`. */
  originalName?: string;
  etag?: string;
}

function setHeaders(response: Response, file: ServedFile): void {
  response.setHeader(
    "Content-Type",
    SCRIPTABLE.has(file.contentType) ? "text/plain" : file.contentType,
  );
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Length", String(file.byteSize));
  response.setHeader("Cache-Control", file.cacheControl);
  if (file.originalName !== undefined) {
    const disposition = INLINE.has(file.contentType) ? "inline" : "attachment";
    const filename = file.originalName.replace(/["\r\n]/g, "");
    response.setHeader("Content-Disposition", `${disposition}; filename="${filename}"`);
  }
  if (file.etag !== undefined) {
    response.setHeader("ETag", file.etag);
  }
}

@Injectable()
class ServeFileInterceptor implements NestInterceptor<ServedFile, StreamableFile> {
  intercept(context: ExecutionContext, next: CallHandler<ServedFile>): Observable<StreamableFile> {
    const response = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((file) => {
        setHeaders(response, file);
        return new StreamableFile(file.body);
      }),
    );
  }
}

/** Every route that streams stored bytes uses this; the handler returns a `ServedFile`. */
export function ServeFile() {
  return <T extends (...args: never[]) => Promise<ServedFile>>(
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<T>,
  ): void => {
    UseInterceptors(ServeFileInterceptor)(target, key, descriptor);
  };
}
