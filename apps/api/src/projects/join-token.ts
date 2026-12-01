import {
  JOIN_TOKEN_DURATION_MS,
  type JoinTokenDuration,
  type JoinTokenStatus,
} from "@abinest/contracts";

export interface JoinTokenLifetime {
  createdAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
}

/** Expiry instant for a duration chosen at `now`. Unlimited tokens do not expire. */
export function expiresAtFor(duration: JoinTokenDuration, now: Date): Date | null {
  const lifetime = JOIN_TOKEN_DURATION_MS[duration];
  return lifetime === null ? null : new Date(now.getTime() + lifetime);
}

// Never persist the result: relaxing the limit must bring back tokens that only the limit expired.
export function effectiveExpiresAt(
  token: Pick<JoinTokenLifetime, "createdAt" | "expiresAt">,
  max: JoinTokenDuration,
): Date | null {
  const capped = expiresAtFor(max, token.createdAt);
  if (!capped || (token.expiresAt && token.expiresAt.getTime() <= capped.getTime())) {
    return token.expiresAt;
  }
  return capped;
}

/** Derived status. A revoke wins over an expiry. */
export function joinTokenStatus(
  token: JoinTokenLifetime,
  now: Date,
  max: JoinTokenDuration,
): JoinTokenStatus {
  if (token.revokedAt) {
    return "revoked";
  }
  const expiresAt = effectiveExpiresAt(token, max);
  if (expiresAt && expiresAt.getTime() <= now.getTime()) {
    return "expired";
  }
  return "active";
}
