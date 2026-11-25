# Tasks

## 1. Contracts and schema

- [x] 1.1 Drop `accessToken` and `refreshToken` from `authSessionSchema`. Remove `refreshSchema` (or stop exporting it). Remove `refreshToken` from `changePasswordSchema`. Verify with `pnpm --filter @abinest/contracts typecheck` that auth session is only `{ user }` and change-password accepts only `currentPassword` + `newPassword`.
- [x] 1.2 Replace Prisma `RefreshToken` with `Session` exactly as `specs/auth-session` requires (`tokenHash` unique, `expiresAt`, `idleExpiresAt`, nullable `revokedAt`/`userAgent`/`ip`, `createdAt`, `User` Cascade, `@@index([userId])`, `@@index([expiresAt])`, `@@map("sessions")`; `User.sessions`; no `family` / `updatedAt`; drop `refresh_tokens`). Create the migration only via `pnpm --filter @abinest/api db:create-migration -- --name replace_refresh_with_sessions`, then `pnpm --filter @abinest/api db:generate`. Verify `prisma validate` and that generated SQL matches the delta spec (no hand-edited SQL, no backfill).

## 2. API session, cookies, CSRF, CORS

- [x] 2.1 Add `SESSION_TTL_DAYS` (default 7) and `SESSION_IDLE_HOURS` (default 12) to the env schema and `AppConfigService`. Require a non-empty `CORS_ORIGINS` allowlist when `NODE_ENV=production` (fail boot). Verify env tests: defaults parse; production + empty CORS list throws.
- [x] 2.2 Add `cookie-parser` and `trust proxy` in `main.ts`. Cookie helpers set/clear `sid` (HttpOnly, SameSite=Lax, Path=/) and `csrf` (not HttpOnly, SameSite=Lax, Path=/). `Secure` on in production or HTTPS. No `Domain`. Verify unit tests for the flag matrix.
- [x] 2.3 Implement `SessionService`: create (raw id + SHA-256 `tokenHash`, both TTLs, ua/ip), lookup+slide idle without passing `expiresAt`, revoke current, revoke others. Verify unit tests for create, valid lookup slide, idle expiry, absolute expiry, revoked row, and missing hash.
- [x] 2.4 Signed CSRF (HMAC with `JWT_ACCESS_SECRET`) and a global mutating guard (Origin/Referer allowlist + `X-CSRF-Token`). Safe methods skip the header. `GET /auth/csrf` (`@Public()`) sets `csrf` and returns `204`. Verify tests: missing header and bad origin reject POST; matching pair allows POST; GET `/auth/me` works without the header.

## 3. Auth HTTP

- [x] 3.1 Login/register: create session, set `sid`+`csrf`, return `{ user }` only. Logout: revoke current session if present, clear `sid`+`csrf`, `204`. Remove `POST /auth/refresh` and `TokenService` issue/rotate. Verify tests: token-less JSON, session row created, logout sets `revokedAt`, refresh route is gone.
- [x] 3.2 Change-password: body is only the password pair; current session from `sid`; revoke every other active session for that user; keep current. Wrong password → `AUTH_INVALID_CREDENTIALS`. Missing/invalid `sid` → `401`, hash unchanged. Verify those three cases.
- [x] 3.3 Replace JWT/Bearer guard with session cookie auth. Protected `GET /auth/me` succeeds with a valid `sid` and fails with only `Authorization: Bearer`. Known-invalid `sid` clears the cookie and returns `401`. Verify those cases.

## 4. Realtime

- [x] 4.1 `RoomsGateway` authenticates from the `sid` cookie via session lookup and ignores `handshake.auth.token` and `Authorization`. Verify connection succeeds with a valid `sid` and is rejected when the cookie is missing, expired, revoked, or when only a client-supplied token field is sent.

## 5. Panel

- [x] 5.1 `http`: `withCredentials: true`, no `Authorization`, attach `X-CSRF-Token` from the `csrf` cookie. Remove token persistence and `refreshSession` from `auth.store`. Hydrate via `GET /auth/csrf` then `GET /auth/me`; `401` → signed out (no refresh). `isAuthenticated` from `user != null`. Boot deletes leftover `abinest.accessToken` / `abinest.refreshToken`. Verify typecheck and that the store exports no token fields.
- [x] 5.2 Router waits for session hydrate. Login/register/logout and `ProfileView` send no refresh token. Avatar preview uses same-origin `src` to `GET /auth/me/avatar` (session cookie; no blob fetch). Verify login → reload stays signed in without storage keys, logout returns to auth screens, password form body has only the two password fields.
- [x] 5.3 `useRealtimeSocket` connects with `withCredentials` and no `auth.token`; watch `user` instead of `accessToken`. Verify the composable no longer reads a token from the store.

## 6. Bruno

- [x] 6.1 Delete `bruno/auth/refresh.bru`. Update remaining auth and bearer requests to the cookie jar + `X-CSRF-Token` on mutations. Login/register expect `{ user }` and `Set-Cookie sid`. Change-password body has no `refreshToken`. Verify the collection has no `auth: bearer`, `{{accessToken}}`, or refresh request.

## 7. Verification

- [x] 7.1 Run `pnpm --filter @abinest/contracts typecheck`, `pnpm --filter @abinest/api typecheck`, `pnpm --filter @abinest/api test`, and `pnpm --filter @abinest/panel typecheck`; fix failures until all pass.
