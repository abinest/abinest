import { createHmac, timingSafeEqual } from "node:crypto";

export interface PeopleSearchCursor {
  kind: "people";
  score: number;
  id: string;
  q: string;
}

export interface RoomsSearchCursor {
  kind: "rooms";
  score: number;
  id: string;
  q: string;
}

export interface FilesSearchCursor {
  kind: "files";
  score: number;
  id: string;
  q: string;
}

export interface MessagesSearchCursor {
  kind: "messages";
  score: number;
  createdAt: string;
  id: string;
  q: string;
}

export type SearchCursor =
  PeopleSearchCursor | RoomsSearchCursor | MessagesSearchCursor | FilesSearchCursor;

/** Signs a seek cursor as `base64url(payload).hmac`. */
export function encodeSearchCursor(key: Buffer, cursor: SearchCursor): string {
  const payload = Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
  return `${payload}.${sign(key, payload)}`;
}

/** Validates HMAC and payload shape; returns null when tampered or malformed. */
export function decodeSearchCursor(
  key: Buffer,
  raw: string | undefined,
  expectedKind: SearchCursor["kind"],
  q: string,
): SearchCursor | null {
  if (!raw) {
    return null;
  }
  const parts = raw.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const [payload, signature] = parts;
  if (!safeEqual(signature, sign(key, payload))) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isSearchCursor(parsed) || parsed.kind !== expectedKind || parsed.q !== q) {
    return null;
  }
  return parsed;
}

function sign(key: Buffer, payload: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function isSearchCursor(value: unknown): value is SearchCursor {
  if (!value || typeof value !== "object") {
    return false;
  }
  const row = value as Record<string, unknown>;
  if (typeof row.q !== "string" || typeof row.id !== "string" || typeof row.score !== "number") {
    return false;
  }
  if (row.kind === "people" || row.kind === "rooms" || row.kind === "files") {
    return true;
  }
  if (row.kind === "messages") {
    return typeof row.createdAt === "string";
  }
  return false;
}
