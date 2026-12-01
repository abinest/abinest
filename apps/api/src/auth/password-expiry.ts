const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** `null` when expiry is off. */
export function passwordExpiresAt(changedAt: Date, expiryDays: number | null): Date | null {
  return expiryDays === null ? null : new Date(changedAt.getTime() + expiryDays * DAY_IN_MS);
}

export function isPasswordExpired(
  changedAt: Date,
  expiryDays: number | null,
  now: number = Date.now(),
): boolean {
  const expiresAt = passwordExpiresAt(changedAt, expiryDays);
  return expiresAt !== null && now >= expiresAt.getTime();
}
