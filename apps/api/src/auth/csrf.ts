import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const CSRF_HEADER = "x-csrf-token";

export { CSRF_HEADER };

/** Issues a signed CSRF value: `nonce.hmac`. */
export function createCsrfToken(key: Buffer): string {
  const nonce = randomBytes(24).toString("base64url");
  const signature = sign(key, nonce);
  return `${nonce}.${signature}`;
}

/** True when the header matches the cookie and the cookie HMAC is valid. */
export function verifyCsrfPair(
  key: Buffer,
  cookieValue: string | undefined,
  headerValue: string | undefined,
): boolean {
  if (!cookieValue || !headerValue) {
    return false;
  }
  if (!safeEqual(cookieValue, headerValue)) {
    return false;
  }
  const parts = cookieValue.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return false;
  }
  const [nonce, signature] = parts;
  const expected = sign(key, nonce);
  return safeEqual(signature, expected);
}

function sign(key: Buffer, nonce: string): string {
  return createHmac("sha256", key).update(nonce).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}
