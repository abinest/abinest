# Spec Delta

## ADDED Requirements

### Requirement: Periodic real-time reauth does not slide idle expiry
After an authenticated real-time connection is established, the server MUST re-check that connection's session at least every 60 seconds by hashing the `sid` cookie and loading the matching `Session` row. That re-check MUST require `revokedAt` null, `expiresAt` in the future, and `idleExpiresAt` in the future. A successful re-check MUST NOT change `idleExpiresAt`. A missing cookie, unknown hash, revoked row, or expired absolute or idle deadline MUST disconnect that connection and MUST NOT authenticate it as another user.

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

## MODIFIED Requirements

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

### Requirement: Logout revokes the current session
`POST /auth/logout` MUST take the session from the `sid` cookie, MUST reject a request body `refreshToken` field, MUST set `revokedAt` on that row when it is present and active, MUST disconnect every real-time connection bound to that session id, MUST clear the `sid` and CSRF cookies, and MUST respond `204` even when the cookie is already absent.

#### Scenario: Logout clears cookies and revokes the row
- **WHEN** a signed-in caller posts logout
- **THEN** the response is `204`, `sid` and CSRF cookies are cleared, and that session row has a non-null `revokedAt`

#### Scenario: Logout without a cookie
- **WHEN** a caller posts logout with no `sid` cookie
- **THEN** the response is `204` and no other user's session is revoked
