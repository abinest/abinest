# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
