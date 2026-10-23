import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const CSRF_HEADER = "x-csrf-token";

export { CSRF_HEADER };

/** Issues a signed CSRF value: `nonce.hmac`. */
export function createCsrfToken(secret: string): string {
  const nonce = randomBytes(24).toString("base64url");
  const signature = sign(secret, nonce);
  return `${nonce}.${signature}`;
}

/** True when the header matches the cookie and the cookie HMAC is valid. */
export function verifyCsrfPair(
  secret: string,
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
  const expected = sign(secret, nonce);
  return safeEqual(signature, expected);
}

function sign(secret: string, nonce: string): string {
  return createHmac("sha256", secret).update(nonce).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}
