# auth-session Specification

## Purpose

Holds the browser identity with an HttpOnly session cookie and a Postgres `Session` record; JS never sees credentials, a session can be revoked instantly, and mutating requests are protected by CSRF.

## Requirements

### Requirement: Session schema replaces refresh tokens
The Prisma schema MUST add a `Session` model mapped to `sessions` with these fields and no others: `id` (`String`, `@id`, `@default(cuid())`); `tokenHash` (`String`, `@unique`); `userId` (`String`); `expiresAt` (`DateTime`, required, no default); `idleExpiresAt` (`DateTime`, required, no default); `revokedAt` (`DateTime?`, nullable, no default); `userAgent` (`String?`, nullable); `ip` (`String?`, nullable); `createdAt` (`DateTime`, `@default(now())`). `Session.user` MUST relation to `User` on `userId` with `onDelete: Cascade`. The model MUST have `@@index([userId])` and `@@index([expiresAt])` and MUST NOT have a `family` field, an `updatedAt` field, or a uniqueness constraint other than `id` and `tokenHash`. The Prisma `RefreshToken` model and the `refresh_tokens` table MUST be removed, including `tokenHash`, `userId`, `family`, `expiresAt`, `revokedAt`, `userAgent`, `ip`, `createdAt`, the `User` relation, `@@index([userId])`, `@@index([family])`, and `@@map("refresh_tokens")`. `User.refreshTokens` MUST be replaced by `User.sessions`. Every other existing `User` field, index, relation, and cascade MUST remain unchanged. Database schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT include a data backfill. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical refresh token rows.

#### Scenario: New table shape
- **WHEN** the schema is applied
- **THEN** `sessions` has the listed columns and indexes, `refresh_tokens` is absent, and `users` has no refresh-token foreign key

#### Scenario: Cascade delete
- **WHEN** a user row is deleted
- **THEN** that user's session rows are deleted

#### Scenario: No backfill
- **WHEN** the schema is applied on an environment that previously stored refresh tokens
- **THEN** no refresh token row is copied into `sessions` and callers must sign in again

### Requirement: Auth credentials are a single HttpOnly session cookie
On successful login or registration the system MUST create one `Session` row whose `tokenHash` is the SHA-256 hash of an opaque session id, MUST set `expiresAt` to `createdAt` plus the configured absolute TTL (default 7 days), MUST set `idleExpiresAt` to now plus the configured idle TTL (default 12 hours), and MUST set a `sid` cookie to the raw session id. The `sid` cookie MUST be `HttpOnly`, host-only (no `Domain`), `SameSite=Lax`, `Path=/`, and `Secure` in production or on HTTPS. The system MUST also set a CSRF cookie that is not `HttpOnly`. The JSON body MUST be the public user and MUST NOT include `accessToken`, `refreshToken`, or the raw session id. The system MUST NOT issue a JWT access token as a request credential and MUST NOT expose `POST /auth/refresh`.

#### Scenario: Login sets the session cookie and omits tokens
- **WHEN** a caller submits valid login credentials
- **THEN** the response is `200` with the public user, `Set-Cookie` includes `sid` as `HttpOnly`, a `Session` row exists for that user, and the JSON body has no `accessToken`, `refreshToken`, or session id

#### Scenario: Register sets the session cookie and omits tokens
- **WHEN** a caller submits a valid registration
- **THEN** the response includes the public user, sets `sid` as `HttpOnly`, inserts one `Session` row, and the JSON body has no access or refresh token

#### Scenario: Refresh route is gone
- **WHEN** a caller posts to `/auth/refresh`
- **THEN** the system does not rotate tokens and does not treat that path as a session API

### Requirement: Requests authenticate from the session record
A protected HTTP request and the initial real-time handshake MUST authenticate by hashing the `sid` cookie and loading a `Session` whose `tokenHash` matches, `revokedAt` is null, `expiresAt` is in the future, and `idleExpiresAt` is in the future. On a successful authenticated HTTP request or a successful initial real-time handshake the system MUST slide `idleExpiresAt` to now plus the idle TTL without exceeding `expiresAt`. Periodic real-time session re-checks MUST authenticate the same way and MUST NOT slide `idleExpiresAt`. A missing cookie, unknown hash, revoked row, or expired absolute or idle deadline MUST fail with `401` for HTTP, MUST NOT treat an `Authorization` header as a session, MUST disconnect a real-time connection that fails the check, and for HTTP MUST clear the `sid` cookie when the presented session is known-invalid. An `Authorization: Bearer` value MUST NOT authenticate the caller.

#### Scenario: Valid session cookie authenticates
- **WHEN** a signed-in caller sends `GET /auth/me` with a valid `sid` cookie
- **THEN** the response is the public user and `idleExpiresAt` moves forward without passing `expiresAt`

#### Scenario: Bearer header is ignored
- **WHEN** a caller sends only an `Authorization: Bearer` JWT and no `sid` cookie
- **THEN** the system responds `401` and does not authenticate

#### Scenario: Idle expiry signs the caller out
- **WHEN** the `sid` cookie matches a row whose `idleExpiresAt` is in the past
- **THEN** the system responds `401`, does not slide the session, and clears `sid`

#### Scenario: Handshake slides idle once
- **WHEN** a signed-in caller opens a real-time connection with a valid `sid` cookie
- **THEN** the connection is authenticated and `idleExpiresAt` moves forward without passing `expiresAt`


#### Scenario: Valid session cookie authenticates
- **WHEN** a signed-in caller sends `GET /auth/me` with a valid `sid` cookie
- **THEN** the response is the public user and `idleExpiresAt` moves forward without passing `expiresAt`

#### Scenario: Bearer header is ignored
- **WHEN** a caller sends only an `Authorization: Bearer` JWT and no `sid` cookie
- **THEN** the system responds `401` and does not authenticate

#### Scenario: Idle expiry signs the caller out
- **WHEN** the `sid` cookie matches a row whose `idleExpiresAt` is in the past
- **THEN** the system responds `401`, does not slide the session, and clears `sid`

### Requirement: JavaScript never reads or stores auth credentials
Browser JavaScript MUST NOT read the `sid` cookie and MUST NOT persist an access token, refresh token, or session id in `localStorage`, `sessionStorage`, IndexedDB, or in-memory application state. The panel MAY read the CSRF cookie. A CSRF cookie MUST NOT be treated as an authentication credential.

#### Scenario: Auth store has no tokens after login
- **WHEN** the panel completes a successful login
- **THEN** application state holds the public user and does not hold an access token, refresh token, or session id

#### Scenario: Storage has no auth keys
- **WHEN** a signed-in user reloads the panel
- **THEN** `localStorage` and `sessionStorage` contain no access token, refresh token, or session id

### Requirement: Logout revokes the current session
`POST /auth/logout` MUST take the session from the `sid` cookie, MUST reject a request body `refreshToken` field, MUST set `revokedAt` on that row when it is present and active, MUST disconnect every real-time connection bound to that session id, MUST clear the `sid` and CSRF cookies, and MUST respond `204` even when the cookie is already absent.

#### Scenario: Logout clears cookies and revokes the row
- **WHEN** a signed-in caller posts logout
- **THEN** the response is `204`, `sid` and CSRF cookies are cleared, and that session row has a non-null `revokedAt`

#### Scenario: Logout without a cookie
- **WHEN** a caller posts logout with no `sid` cookie
- **THEN** the response is `204` and no other user's session is revoked


#### Scenario: Logout clears cookies and revokes the row
- **WHEN** a signed-in caller posts logout
- **THEN** the response is `204`, `sid` and CSRF cookies are cleared, and that session row has a non-null `revokedAt`

#### Scenario: Logout without a cookie
- **WHEN** a caller posts logout with no `sid` cookie
- **THEN** the response is `204` and no other user's session is revoked

### Requirement: Mutating requests require CSRF
Every state-changing HTTP request (`POST`, `PATCH`, `PUT`, `DELETE`) MUST be rejected unless the request `Origin` (or `Referer` when `Origin` is absent) matches the allowed origin list or the request host, and the `X-CSRF-Token` header equals the signed CSRF cookie. A CSRF failure MUST NOT authenticate the caller and MUST NOT perform the mutation. Safe methods (`GET`, `HEAD`, `OPTIONS`) MUST NOT require the CSRF header. `GET /auth/csrf` MUST set a CSRF cookie that is not `HttpOnly` and MUST respond `204`. Login, registration, and logout MUST also set or rotate that CSRF cookie. The CSRF cookie MUST NOT be sufficient to authenticate a caller by itself.

#### Scenario: Valid CSRF header allows a write
- **WHEN** a signed-in caller sends a profile name write with a matching `X-CSRF-Token` and an allowed `Origin`
- **THEN** the write is evaluated under the existing feature rules

#### Scenario: Missing CSRF header blocks a write
- **WHEN** a signed-in caller sends a state-changing request without `X-CSRF-Token`
- **THEN** the system rejects the request and the resource is unchanged

#### Scenario: Cross-site origin is rejected
- **WHEN** a state-changing request includes a valid CSRF pair but an `Origin` that is not the request host and not on the allowlist
- **THEN** the system rejects the request and the resource is unchanged

#### Scenario: GET does not require CSRF
- **WHEN** a signed-in caller sends `GET /auth/me` with a valid `sid` cookie and no CSRF header
- **THEN** the request is authenticated and returns the public user

### Requirement: Production requires an explicit CORS origin allowlist
When the process runs in production the system MUST fail to start if the CORS origin allowlist is empty. Credentialed CORS MUST allow only those origins. When the process is not in production an empty allowlist MAY reflect the request origin for local development.

#### Scenario: Production without origins fails boot
- **WHEN** the API starts in production with an empty CORS origin list
- **THEN** startup fails before the process accepts traffic

#### Scenario: Production reflects no arbitrary origin
- **WHEN** the API runs in production with a configured allowlist and a credentialed request arrives from an origin outside that list
- **THEN** the CORS response does not grant that origin credentialed access

### Requirement: Panel hydrates the session without stored tokens
On boot the panel MUST treat the caller as signed-in only after `GET /auth/me` succeeds with the session cookie. If that read returns `401` the panel MUST treat the caller as signed out and MUST send them to the login screen when the route requires auth. The panel MUST NOT call a refresh endpoint. The panel HTTP client MUST send cookies (`credentials` included) and MUST NOT attach an `Authorization` header.

#### Scenario: Reload restores the session from the cookie
- **WHEN** a signed-in user reloads a protected route and the `sid` cookie is still valid
- **THEN** `GET /auth/me` succeeds, the shell shows the user, and no token is read from web storage

#### Scenario: Dead session goes to login
- **WHEN** the `sid` cookie is missing or `/auth/me` returns `401`
- **THEN** the panel shows the login screen for a protected route and keeps no token in storage

### Requirement: Periodic real-time reauth does not slide idle expiry
After an authenticated real-time connection is established, the server MUST re-check that connection's session at least every 60 seconds by hashing the `sid` cookie and loading the matching `Session` row. That re-check MUST require `revokedAt` null, `expiresAt` in the future, and `idleExpiresAt` in the future. A successful re-check MUST NOT change `idleExpiresAt`. A missing cookie, unknown hash, revoked row, or expired absolute or idle deadline MUST disconnect that connection and MUST NOT authenticate it as another user.

#### Scenario: Idle deadline is not extended by a quiet tab
- **WHEN** an authenticated real-time connection stays open without HTTP traffic until the session's `idleExpiresAt` is in the past
- **THEN** the next periodic re-check disconnects that connection and leaves `idleExpiresAt` in the past

#### Scenario: Valid periodic re-check keeps the connection
- **WHEN** a periodic re-check finds an active unexpired session
- **THEN** the connection stays authenticated and `idleExpiresAt` is unchanged by that re-check


#### Scenario: Idle deadline is not extended by a quiet tab
- **WHEN** an authenticated real-time connection stays open without HTTP traffic until the session's `idleExpiresAt` is in the past
- **THEN** the next periodic re-check disconnects that connection and leaves `idleExpiresAt` in the past

#### Scenario: Valid periodic re-check keeps the connection
- **WHEN** a periodic re-check finds an active unexpired session
- **THEN** the connection stays authenticated and `idleExpiresAt` is unchanged by that re-check

### Requirement: Revoked sessions disconnect their real-time connections
When a `Session` row is revoked, every authenticated real-time connection bound to that session id MUST be disconnected immediately. Logout MUST disconnect connections for the revoked current session. A successful password change MUST disconnect connections for every other revoked session of that user and MUST leave connections for the current session authenticated.

#### Scenario: Logout drops the socket
- **WHEN** a signed-in caller posts logout while that session has an open real-time connection
- **THEN** that connection is disconnected and later presence occupancy does not count it

#### Scenario: Password change drops other devices
- **WHEN** a signed-in caller changes password while another device holds a revoked session with an open connection
- **THEN** the other device's connection is disconnected and the current session's connection remains


#### Scenario: Logout drops the socket
- **WHEN** a signed-in caller posts logout while that session has an open real-time connection
- **THEN** that connection is disconnected and later presence occupancy does not count it

#### Scenario: Password change drops other devices
- **WHEN** a signed-in caller changes password while another device holds a revoked session with an open connection
- **THEN** the other device's connection is disconnected and the current session's connection remains

### Requirement: BOT accounts cannot authenticate
A `User` whose role is `BOT` MUST NOT receive a session. Login with that user's email MUST respond `401` and `AUTH_INVALID_CREDENTIALS` whether or not the password matches, the same as an unknown email. Presenting a `sid` cookie whose session user is `BOT` MUST fail like an invalid session and MUST NOT slide idle expiry. Registration MUST keep creating `USER` accounts and MUST NOT create `BOT`.

#### Scenario: Bot email cannot log in
- **WHEN** a caller posts login with email `hello@bot.example.com` for the hello persona
- **THEN** the response is `401` and `AUTH_INVALID_CREDENTIALS` and no `Session` row is created

#### Scenario: Bot session cookie is rejected
- **WHEN** a request presents a `sid` whose user role is `BOT`
- **THEN** the response is `401` and the handler does not run as that user

#### Scenario: Register stays human
- **WHEN** a caller registers a new account
- **THEN** the created user role is `USER`

### Requirement: Authentication reports an expired password
A successful session authentication MUST report whether the user's password is expired, computed as `password-policy` defines. An expired password MUST NOT make authentication fail: the session stays valid, `idleExpiresAt` slides as usual on HTTP requests and the handshake, and the caller keeps the `sid` cookie. The global session guard MUST reject a request from a user with an expired password with `403` and `AUTH_PASSWORD_EXPIRED` unless the endpoint is explicitly marked as allowed with an expired password. Only `GET /auth/me` and `POST /auth/password/change` MUST be marked. A new endpoint MUST be blocked without any extra step.

#### Scenario: Valid session with an expired password
- **WHEN** a request carries a valid `sid` of a user with an expired password and targets an endpoint that is not marked
- **THEN** the response is `403` with `AUTH_PASSWORD_EXPIRED`, `sid` is not cleared and `idleExpiresAt` moves forward

#### Scenario: Marked endpoint
- **WHEN** the same user requests `GET /auth/me`
- **THEN** the handler runs and returns the user

#### Scenario: Revoked session still wins
- **WHEN** a request carries the `sid` of a revoked session of a user with an expired password
- **THEN** the response is `401`

### Requirement: Real-time authentication honours an expired password
The initial real-time handshake MUST refuse a user whose password is expired. The periodic re-check MUST disconnect the connection of a user whose password has expired, without sliding `idleExpiresAt`. After a successful password change the user MUST be able to connect again.

#### Scenario: Re-check drops the connection
- **WHEN** a connected user's password expires and the next periodic re-check runs
- **THEN** that connection is disconnected and `idleExpiresAt` is unchanged by the re-check

### Requirement: Authentication reports a pending email verification
A successful session authentication MUST report whether the user is pending, as `email-verification` defines. A pending user MUST NOT fail authentication: the session stays valid, `idleExpiresAt` slides as usual on HTTP requests and the handshake, and the caller keeps the `sid` cookie.

#### Scenario: Valid session, pending user
- **WHEN** a request carries a valid `sid` of a pending user and targets an endpoint that is not marked
- **THEN** the response is `403` with `EMAIL_NOT_VERIFIED`, `sid` is not cleared and `idleExpiresAt` moves forward

#### Scenario: Revoked session still wins
- **WHEN** a request carries the `sid` of a revoked session of a pending user
- **THEN** the response is `401`

#### Scenario: Setting off
- **WHEN** an unverified user's session makes a request while verification is not required
- **THEN** the guard lets the request through

### Requirement: The guard rejects a pending user
The global session guard MUST reject a request from a pending user with `403` and `EMAIL_NOT_VERIFIED` unless the endpoint is explicitly marked as allowed for a pending user. That check MUST run before the expired-password check.

#### Scenario: Unmarked endpoint
- **WHEN** a pending user requests an endpoint that is not marked
- **THEN** the response is `403` with `EMAIL_NOT_VERIFIED`

#### Scenario: Both gates
- **WHEN** a pending user with an expired password requests an unmarked endpoint
- **THEN** the response is `403` with `EMAIL_NOT_VERIFIED`, not `AUTH_PASSWORD_EXPIRED`

### Requirement: Self user reports whether verification is pending
The public user returned for the authenticated caller by `GET /auth/me`, `POST /auth/login` and `POST /auth/register` MUST include `emailVerificationPending`, a boolean. Other-user shapes MUST NOT include it.

#### Scenario: Sign-in of a pending user
- **WHEN** a pending user signs in
- **THEN** the response user has `emailVerified` `false` and `emailVerificationPending` `true`

#### Scenario: Admin list
- **WHEN** an admin lists users
- **THEN** no user in the response has `emailVerificationPending`

### Requirement: A password reset revokes every session
Revoking sessions for a successful password reset MUST revoke every active session of the user, without keeping any, and MUST disconnect the real-time connections bound to them.

#### Scenario: Reset drops all devices
- **WHEN** a user completes a password reset while two sessions have open real-time connections
- **THEN** both sessions are revoked and both connections are disconnected
