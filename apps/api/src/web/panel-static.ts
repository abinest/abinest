import { existsSync } from "node:fs";
import { join } from "node:path";
import { type Readable } from "node:stream";

import { type RequestHandler } from "express";
import sirv from "sirv";

const RESERVED_PREFIXES = ["/api", "/socket.io", "/livekit"];
const ASSETS_PREFIX = "/assets";
const ASSETS_CACHE_CONTROL = "public, max-age=31536000, immutable";
const FILES_CACHE_CONTROL = "no-cache";

export function createPanelMiddleware(dir: string): RequestHandler | undefined {
  if (!existsSync(join(dir, "index.html"))) {
    return undefined;
  }

  const assets = createFileServer(dir, ASSETS_CACHE_CONTROL, { single: false });
  // `ignores: false` because sirv otherwise skips the fallback for any path with an extension.
  const pages = createFileServer(dir, FILES_CACHE_CONTROL, { single: true, ignores: false });

  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    // Express matches routes without regard to case, so the prefixes must too.
    const path = decodePath(req.path).toLowerCase();
    if (RESERVED_PREFIXES.some((prefix) => isUnder(path, prefix))) {
      next();
      return;
    }
    const accepted = req.headers["accept-encoding"];
    if (typeof accepted === "string") {
      req.headers["accept-encoding"] = withoutRefusedEncodings(accepted);
    }
    // sirv pipes the file, and `pipe` leaves the source open when the client disconnects.
    res.once("unpipe", (source: Readable) => source.destroy());
    const serve = isUnder(path, ASSETS_PREFIX) ? assets : pages;
    serve(req, res, next);
  };
}

function createFileServer(
  dir: string,
  cacheControl: string,
  fallback: { single: boolean; ignores?: false },
) {
  return sirv(dir, {
    ...fallback,
    dev: false,
    etag: true,
    brotli: true,
    gzip: true,
    setHeaders: (res, pathname) => {
      res.setHeader("Cache-Control", cacheControl);
      // sirv's MIME table has no `.ico`, so it would send the file without a Content-Type.
      if (pathname.endsWith(".ico")) {
        res.setHeader("Content-Type", "image/x-icon");
      }
    },
  });
}

// sirv only looks for a coding's name in the header, so a refusal such as `br;q=0` must go first.
function withoutRefusedEncodings(header: string): string {
  return header
    .split(",")
    .filter((entry) => !/;\s*q=0(\.0{0,3})?\s*$/i.test(entry))
    .join(",");
}

function isUnder(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

// sirv decodes the path before looking it up, so an encoded prefix must not pass the checks.
function decodePath(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}
