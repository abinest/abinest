# Spec Delta

## MODIFIED Requirements

### Requirement: Authenticated caller opens a personal real-time connection
The panel MUST open a real-time connection only while it has a valid signed-in cookie session. The server MUST derive the caller identity from the `sid` cookie by loading the matching active `Session` row and MUST NOT accept a client-supplied user id, access token, or refresh token in the handshake payload as identity or authorization. An absent, invalid, revoked, or expired session cookie MUST NOT establish an authenticated connection. A successful connection MUST receive only events addressed to that caller until the caller subscribes to a visible room. The client MUST NOT send a token in script.

#### Scenario: Valid session connects
- **WHEN** a signed-in caller opens the real-time connection with a valid `sid` cookie
- **THEN** the connection is authenticated as that session's user and can receive that caller's personal events

#### Scenario: Client cannot select another identity
- **WHEN** a caller supplies another user's id or a token field while connecting
- **THEN** the server ignores that value for identity and MUST NOT deliver the other user's events

#### Scenario: Expired session is rejected
- **WHEN** a caller opens a connection with an expired, revoked, or missing `sid` cookie
- **THEN** the connection is rejected and no room or personal event is delivered
