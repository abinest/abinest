## ADDED Requirements

### Requirement: Authentication reports an expired password
A successful session authentication MUST report whether the user's password is expired, computed as `password-policy` defines. An expired password MUST NOT make authentication fail: the session stays valid, `idleExpiresAt` slides as usual on HTTP requests and the handshake, and the caller keeps the `sid` cookie. The global session guard MUST reject a request from a user with an expired password with `403` and `AUTH_PASSWORD_EXPIRED` unless the endpoint is explicitly marked as allowed with an expired password. Only `GET /auth/me` and `POST /auth/change-password` MUST be marked. A new endpoint MUST be blocked without any extra step.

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
