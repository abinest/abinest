import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { EMAIL_CODE_LENGTH } from "@abinest/contracts";

import { type EmailCodePurpose } from "../generated/prisma/client";

export const EMAIL_CODE_TTL_MS = 15 * 60 * 1000;
export const EMAIL_CODE_RESEND_INTERVAL_MS = 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

export function generateEmailCode(): string {
  return randomInt(0, 10 ** EMAIL_CODE_LENGTH)
    .toString()
    .padStart(EMAIL_CODE_LENGTH, "0");
}

/**
 * Only 10^6 codes exist, so a bare hash of the code is reversible from a leaked table.
 * The key is derived from the server secret and the input is bound to user and purpose.
 */
export function hashEmailCode(
  secret: string,
  userId: string,
  purpose: EmailCodePurpose,
  code: string,
): string {
  const key = createHmac("sha256", secret).update("email-code").digest();
  return createHmac("sha256", key).update(`${userId}:${purpose}:${code}`).digest("hex");
}

export function emailCodeHashesMatch(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
