import { type JoinTokenDuration, type JoinTokenStatus } from "@abinest/contracts";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const DURATION_MS: Record<Exclude<JoinTokenDuration, "unlimited">, number> = {
  "1h": HOUR_MS,
  "1d": DAY_MS,
  "7d": 7 * DAY_MS,
  "30d": 30 * DAY_MS,
};

/** Expiry instant for a duration chosen at `now`. Unlimited tokens do not expire. */
export function expiresAtFor(duration: JoinTokenDuration, now: Date): Date | null {
  if (duration === "unlimited") {
    return null;
  }
  return new Date(now.getTime() + DURATION_MS[duration]);
}

/** Derived status. A revoke wins over an expiry. */
export function joinTokenStatus(
  token: { revokedAt: Date | null; expiresAt: Date | null },
  now: Date,
): JoinTokenStatus {
  if (token.revokedAt) {
    return "revoked";
  }
  if (token.expiresAt && token.expiresAt.getTime() <= now.getTime()) {
    return "expired";
  }
  return "active";
}
