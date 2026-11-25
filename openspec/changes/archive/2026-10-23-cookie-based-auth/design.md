# Design

## Context

Today `JwtStrategy` reads a Bearer JWT; `TokenService` produces an access JWT + a hashed refresh (family/rotation); the panel keeps both in `localStorage`. Redis does not exist for auth; notification Redis is opt-in. Vite/nginx `/api` + `/socket.io` are same origin. The schema fields are in `specs/auth-session/spec.md`. Motivation: proposal.md.

## Goals / Non-Goals

**Goals:**

- A `sid` → `Session` lookup on every request; logout/password change should drop other devices immediately.
- The panel and Socket.IO are cookie-only; CSRF + a production CORS allowlist.

**Non-Goals:**

- A JWT access cookie, refresh rotation, `POST /auth/refresh`.
- A Redis/session store, split domain / `SameSite=None`.
- A device list UI, the `__Host-` prefix.

## Decisions

### Opaque session, not JWT

`SessionService` produces a raw id (`randomBytes` base64url), writes its SHA-256 hash, and puts the raw value in the cookie. On every protected request the guard does a hash lookup + a `revokedAt` / `expiresAt` / `idleExpiresAt` check, then slides the idle time. `JwtStrategy` / `issueTokens` / `rotate` are removed. `JwtModule` leaves the request path (and the package is dropped too if no other signing is needed).

Alternative (JWT cookie + RefreshToken): revocation is not immediate, and silent refresh remains. Alternative (Redis session): new infrastructure; a single-node Postgres is enough.

### Cookie set

| Cookie | Value | HttpOnly | SameSite | Path | Secure |
|---|---|---|---|---|---|
| `sid` | opaque session id | yes | Lax | `/` | production or HTTPS |
| `csrf` | signed random | no | Lax | `/` | production or HTTPS |

There is no `Domain`. Behind nginx, `trust proxy` — `X-Forwarded-Proto` must not break the `Secure` decision.

### Lifetime

`SESSION_TTL_DAYS` default 7 → `expiresAt`. `SESSION_IDLE_HOURS` default 12 → `idleExpiresAt`. Slide: `min(now + idle, expiresAt)`. If either is in the past, 401 and clear `sid`. There is no `POST /auth/refresh`; panel 401 → login.

### CSRF and CORS

Same as the earlier decision: `GET /auth/csrf`, HMAC (`JWT_ACCESS_SECRET`; a new `CSRF_SECRET` is not needed — the existing secret), Origin + `X-CSRF-Token` on mutating requests. In production an empty `CORS_ORIGINS` fails boot.

### Schema implementation

Create-only `replace_refresh_with_sessions` (or an equivalent name). The SQL is not written by hand. No backfill. Dev/local hard reset. The schema truth is in the spec.

### Panel / Socket / Bruno

`withCredentials`, CSRF header, no `Authorization`. Store: `user` + `sessionReady`. Boot deletes the old `abinest.accessToken` / `refreshToken`. The socket handshake uses the `sid` cookie; `auth.token` is ignored. Bruno uses a cookie jar; `refresh.bru` is deleted.

```mermaid
sequenceDiagram
  participant Panel
  participant Browser
  participant API
  participant DB

  Panel->>API: GET /auth/csrf
  API-->>Browser: Set-Cookie csrf
  API-->>Panel: 204

  Panel->>API: POST /auth/login Origin + X-CSRF-Token
  API->>DB: insert Session tokenHash
  API-->>Browser: Set-Cookie sid HttpOnly Lax, csrf
  API-->>Panel: 200 { user }

  Panel->>API: GET /auth/me sid cookie
  API->>DB: find Session by hash, slide idleExpiresAt
  API-->>Panel: 200 public user

  Panel->>API: PATCH /auth/me Origin + X-CSRF-Token + sid
  API->>DB: validate Session then update User
  API-->>Panel: 200 public user

  Note over Panel,API: expired or revoked sid
  Panel->>API: GET /auth/me
  API-->>Browser: clear sid
  API-->>Panel: 401
  Panel->>Panel: login route

  Panel->>API: Socket.IO handshake cookie sid
  API->>DB: Session lookup
  API-->>Panel: connected as session user
```

## Risks / Trade-offs

- [A DB lookup on every request] → `tokenHash` unique + `userId`/`expiresAt` index; Redis later if scale requires it.
- [Idle 12 hours] → a long-open tab drops silently; 401 → login, no refresh.
- [Breaking drop] → Old refresh rows and Bearer clients break; panel + Bruno in the same release.
- [Same-origin lock] → An absolute `API_BASE_URL` does not send the cookie to another origin.

## Migration Plan

A create-only migration: add `Session` + drop `RefreshToken`. No backfill; everyone logs in again. Rollback: not applying the migration / going back to the `RefreshToken` + JWT path (a separate change). The old localStorage keys are deleted at panel boot.

## Open Questions

None.
