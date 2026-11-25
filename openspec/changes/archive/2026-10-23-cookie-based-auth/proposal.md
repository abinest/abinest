# Proposal

## Why

The panel session keeps the JWT access + refresh tokens in `localStorage` and sends them with a Bearer header. XSS can read the token; revoking a session instantly on the server depends on family/rotation. The credential should live in an HttpOnly cookie, identity should be verified on every request from the server session record, JS should not see a token, and CSRF should be closed.

## What Changes

- **BREAKING:** The access JWT and `RefreshToken` (hash, family, rotation) are removed. Identity is a single opaque session id; the value lives only in the `sid` HttpOnly cookie, and the server keeps its SHA-256 hash in a Postgres `Session` row.
- Prisma: a `Session` model is added; `RefreshToken` and `refresh_tokens` are dropped; `User.sessions` replaces `User.refreshTokens`. The delta spec lists every column, index, cascade, the migration and the absence of a backfill. Create-only migration; local hard-reset. Existing refresh tokens are invalid — everyone logs in again.
- **BREAKING:** `accessToken` / `refreshToken` leave the login/register/refresh JSON body. `POST /auth/refresh` is removed. `refreshToken` leaves the logout and change-password body.
- **BREAKING:** The panel and Socket.IO identity comes from the `sid` cookie + the `Session` record. `Authorization: Bearer` and `socket.auth.token` are removed. JS stores no auth token in any storage.
- Session lifetime: absolute `SESSION_TTL_DAYS` (default 7), idle `SESSION_IDLE_HOURS` (default 12). An authenticated request slides the idle time; `createdAt + absolute` is not exceeded. An expired or revoked session gets 401 and the cookie is cleared.
- Logout revokes the current session. A password change revokes the other sessions; the current `sid` stays.
- CSRF: production origin allowlist; signed double-submit on mutating requests (`csrf` readable) + `X-CSRF-Token`.
- Same-origin (Vite / nginx proxy). Split domain / `SameSite=None` is out of scope.
- `design.md` shows the login / session lookup / CSRF / socket flow with Mermaid. The schema truth is in the delta spec.

## Capabilities

### New Capabilities

- `auth-session`: The Postgres `Session` schema, the `sid` cookie, CSRF, production CORS, login/logout/hydrate, idle/absolute lifetime, and the panel's tokenless session.

### Modified Capabilities

- `panel-shell`: The session is the result of `/auth/me`; 401 goes to login (no silent refresh); sign-out closes the session cookie.
- `realtime-room-events`: The connection identity comes from the `sid` session record; the client sends no token.
- `user-profile`: A password change keeps the current session and revokes the others; there is no `refreshToken` in the body. The avatar is uploaded with the cookie credential.

## Impact

- DB: `Session` add + `RefreshToken` drop; create-only migration; no backfill. The delta spec must list every schema change.
- `@abinest/contracts`: `authSession` is only `{ user }`; the refresh contract is removed; `refreshToken` is removed from change-password.
- `apps/api`: `SessionService`, the `sid`/`csrf` cookies, the CSRF guard, the session guard (instead of the JWT strategy), production `CORS_ORIGINS`, the Socket.IO session cookie, the Bruno cookie jar. `TokenService` issue/rotate are removed.
- `apps/panel`: a tokenless store; `withCredentials`; 401 → login; socket cookie.
- The `files` / `admin-users` business rules do not change; identity comes from the session.
