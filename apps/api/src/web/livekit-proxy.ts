import {
  type ClientRequest,
  request as httpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type ServerResponse,
  STATUS_CODES,
} from "node:http";
import { request as httpsRequest } from "node:https";
import { type Duplex, pipeline } from "node:stream";
import { urlToHttpOptions } from "node:url";

import { Logger } from "@nestjs/common";

import { type AppConfigService, type LiveKitConfig } from "../config/app-config.service";

export const SIGNALING_PREFIX = "/livekit";
export const UPSTREAM_TIMEOUT_MS = 10_000;

// LiveKit serves its server API on the same port; browsers only ever need the signaling paths.
const SIGNALING_PATH = /^\/rtc(\/[A-Za-z0-9]+)*\/?$/;
const HOP_BY_HOP_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

export interface LiveKitProxyConfig extends Pick<AppConfigService, "callsConfigured"> {
  readonly liveKit: Pick<LiveKitConfig, "url">;
}

/**
 * Join tokens travel in the query string, so nothing here may log a request URL, its headers or
 * an error object.
 */
export class LiveKitSignalingProxy {
  private readonly logger = new Logger(LiveKitSignalingProxy.name);

  constructor(
    private readonly config: LiveKitProxyConfig,
    private readonly timeoutMs = UPSTREAM_TIMEOUT_MS,
  ) {}

  /** `req.url` must already be relative to the signaling prefix. */
  handleRequest(req: IncomingMessage, res: ServerResponse): void {
    const path = this.resolvePath(req.url ?? "");
    if (path === undefined) {
      endWith(res, 404);
      return;
    }

    let upstream: ClientRequest;
    try {
      upstream = this.openUpstream(path, req.method, requestHeaders(req));
    } catch (error) {
      this.logFailure(error);
      endWith(res, 502);
      return;
    }
    upstream.on("response", (answer) => {
      res.writeHead(answer.statusCode ?? 502, responseHeaders(answer.headers));
      pipeline(answer, res, () => undefined);
    });
    upstream.on("error", (error) => {
      // Destroyed means the client left first, which is not a LiveKit failure.
      if (res.destroyed) {
        return;
      }
      this.logFailure(error);
      if (res.headersSent) {
        res.destroy();
      } else {
        endWith(res, 502);
      }
    });
    res.once("close", () => upstream.destroy());
    req.pipe(upstream);
  }

  /** `req.url` still carries the signaling prefix, because upgrades never pass through Express. */
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    // First, because a reset from a client without an error listener would end the process.
    socket.on("error", () => socket.destroy());
    const path = this.resolvePath((req.url ?? "").slice(SIGNALING_PREFIX.length));
    if (path === undefined) {
      refuseUpgrade(socket, 404);
      return;
    }

    let upstream: ClientRequest;
    try {
      upstream = this.openUpstream(path, req.method, {
        ...requestHeaders(req),
        connection: "Upgrade",
        upgrade: req.headers.upgrade,
      });
    } catch (error) {
      this.logFailure(error);
      refuseUpgrade(socket, 502);
      return;
    }
    const abandon = () => upstream.destroy();
    socket.once("close", abandon);

    upstream.on("upgrade", (answer, upstreamSocket, upstreamHead) => {
      socket.off("close", abandon);
      if (socket.destroyed) {
        upstreamSocket.destroy();
        return;
      }
      writeResponseHead(socket, answer, headerLines(answer.rawHeaders, ["set-cookie"]));
      socket.write(upstreamHead);
      upstreamSocket.write(head);
      joinSockets(socket, upstreamSocket);
    });
    upstream.on("response", (answer) => {
      // The body is delimited by closing the connection, so the upstream framing is dropped.
      writeResponseHead(socket, answer, [
        ...headerLines(answer.rawHeaders, [...HOP_BY_HOP_HEADERS, "set-cookie"]),
        "Connection: close",
      ]);
      pipeline(answer, socket, () => socket.destroy());
    });
    upstream.on("error", (error) => {
      if (socket.destroyed) {
        return;
      }
      this.logFailure(error);
      refuseUpgrade(socket, 502);
    });
    upstream.end();
  }

  private resolvePath(relativeUrl: string): string | undefined {
    return this.config.callsConfigured ? signalingPath(relativeUrl) : undefined;
  }

  private openUpstream(
    path: string,
    method: string | undefined,
    headers: OutgoingHttpHeaders,
  ): ClientRequest {
    const target = new URL(this.config.liveKit.url);
    const secure = target.protocol === "https:" || target.protocol === "wss:";
    const send = secure ? httpsRequest : httpRequest;
    const upstream = send({
      protocol: secure ? "https:" : "http:",
      hostname: urlToHttpOptions(target).hostname,
      port: target.port || (secure ? 443 : 80),
      path: `${target.pathname.replace(/\/$/, "")}${path}`,
      method,
      headers,
      agent: false,
    });

    // Bounds only the wait for an answer; an open signaling connection may stay quiet.
    const timer = setTimeout(() => {
      upstream.destroy(Object.assign(new Error("LiveKit did not answer"), { code: "ETIMEDOUT" }));
    }, this.timeoutMs);
    const answered = () => clearTimeout(timer);
    upstream.once("response", answered);
    upstream.once("close", answered);
    return upstream;
  }

  private logFailure(error: unknown): void {
    const code =
      typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    this.logger.warn(`LiveKit signaling failed: ${typeof code === "string" ? code : "UNKNOWN"}`);
  }
}

function signalingPath(relativeUrl: string): string | undefined {
  const queryStart = relativeUrl.indexOf("?");
  const rawPath = queryStart === -1 ? relativeUrl : relativeUrl.slice(0, queryStart);
  if (!rawPath.startsWith("/")) {
    return undefined;
  }
  // Parsing resolves dot segments, also percent-encoded ones, before the path is checked.
  const { pathname } = new URL(`http://signaling.invalid${rawPath}`);
  if (!SIGNALING_PATH.test(pathname)) {
    return undefined;
  }
  return queryStart === -1 ? pathname : `${pathname}${relativeUrl.slice(queryStart)}`;
}

function requestHeaders(req: IncomingMessage): OutgoingHttpHeaders {
  // Without `host`, Node derives both Host and the TLS server name from the target.
  const headers = endToEndHeaders(req.headers, ["cookie", "host"]);
  headers["x-forwarded-for"] = [req.headers["x-forwarded-for"], req.socket.remoteAddress]
    .flat()
    .filter(Boolean)
    .join(", ");
  headers["x-forwarded-proto"] ??= "encrypted" in req.socket ? "https" : "http";
  return headers;
}

function responseHeaders(headers: IncomingHttpHeaders): OutgoingHttpHeaders {
  // A same-origin cookie set by LiveKit could overwrite the session cookie.
  return endToEndHeaders(headers, ["set-cookie"]);
}

function endToEndHeaders(headers: IncomingHttpHeaders, alsoDrop: string[]): OutgoingHttpHeaders {
  const named = (headers.connection ?? "").split(",").map((name) => name.trim().toLowerCase());
  const dropped = new Set([...HOP_BY_HOP_HEADERS, ...named, ...alsoDrop]);
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !dropped.has(name)));
}

export function refuseUpgrade(socket: Duplex, status: number): void {
  socket.on("error", () => socket.destroy());
  socket.once("finish", () => socket.destroy());
  socket.end(
    `HTTP/1.1 ${status} ${STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
}

function headerLines(rawHeaders: string[], dropped: string[]): string[] {
  return rawHeaders.flatMap((name, index) =>
    index % 2 === 0 && !dropped.includes(name.toLowerCase())
      ? [`${name}: ${rawHeaders[index + 1]}`]
      : [],
  );
}

function writeResponseHead(socket: Duplex, answer: IncomingMessage, headers: string[]): void {
  const statusLine = `HTTP/1.1 ${answer.statusCode} ${answer.statusMessage}`;
  // latin1 is what Node decoded the headers with, so their bytes survive unchanged.
  socket.write([statusLine, ...headers, "", ""].join("\r\n"), "latin1");
}

// Either side ending or failing takes the other one with it, after pending bytes are flushed.
function joinSockets(client: Duplex, upstream: Duplex): void {
  for (const [from, to] of [
    [client, upstream],
    [upstream, client],
  ] as const) {
    from.on("error", () => from.destroy());
    from.once("close", () => {
      if (!to.writableEnded) {
        to.destroy();
      }
    });
    to.once("finish", () => to.destroy());
    from.pipe(to);
  }
}

function endWith(res: ServerResponse, status: number): void {
  res.writeHead(status).end();
}
