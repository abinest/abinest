import { type UserRole } from "@app/contracts";

/**
 * Server-only auth types. Shared auth contracts (request/response shapes and the
 * authenticated `AuthUser` identity) live in `@app/contracts`.
 */

/** Signed into the access token. Internal JWT detail — not part of the wire contract. */
export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

/** Claims required to mint an access + refresh token pair. */
export interface TokenSubject {
  userId: string;
  email: string;
  role: UserRole;
}
