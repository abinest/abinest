# Spec Delta

## ADDED Requirements

### Requirement: Authenticated connection carries session occupancy
A successful real-time handshake MUST store the authenticated `userId` and `sessionId` on that connection and MUST count the connection toward that user's presence occupancy. The connection MUST join the existing personal user channel for that `userId`. The client MUST NOT send a user id, session id, or occupancy claim in script. Occupancy across API replicas MUST use the same adapter already required for room events when more than one API replica is running.

#### Scenario: Handshake binds the session
- **WHEN** a signed-in caller opens the real-time connection with a valid `sid` cookie
- **THEN** the connection is bound to that session id and counts toward that user's occupancy

#### Scenario: Client cannot claim occupancy
- **WHEN** a caller supplies another user's id while connecting
- **THEN** occupancy for the other user does not increase

### Requirement: Caller watches presence on the existing namespace
An authenticated connection on the existing `/rooms` real-time namespace MUST be able to replace its presence watch set and MUST receive presence snapshot and `presence.updated` events through the same event envelope used for room events. Room subscribe and unsubscribe behavior MUST remain unchanged. A caller MUST NOT receive another user's personal events by watching that user.

#### Scenario: Watch uses the rooms connection
- **WHEN** a signed-in caller who already has a room connection sends a presence watch list
- **THEN** the acknowledgement returns public statuses on that same connection

#### Scenario: Watching is not a personal-channel join
- **WHEN** a caller watches another user
- **THEN** that caller does not receive the other user's unread, read, or directory personal events
