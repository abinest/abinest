# Spec Delta

## ADDED Requirements

### Requirement: Caller resolves people who can see a visible room
A signed-in caller who can see a room MUST be able to call `GET /api/v1/rooms/:id/people` with `ids`, a comma-separated list of 1 to 50 distinct user ids. The response MUST be `{ people }`, one item with public fields `id`, `email`, `name` and `avatarUpdatedAt` for each requested id whose user can currently see that room. Other ids MUST be omitted. The read MUST NOT change stored rows.

#### Scenario: Members are resolved
- **WHEN** a participant of `GROUP` room `r1` requests people `u1,u2` and both are participants
- **THEN** the response lists `u1` and `u2` with `id`, `email`, `name` and `avatarUpdatedAt`

#### Scenario: Former member is omitted
- **WHEN** a member of `CHAT` room `r1` requests people `u1,u9` and `u9` no longer has a membership on the room's project
- **THEN** the response lists only `u1`

#### Scenario: Unknown id is omitted
- **WHEN** the caller requests an id that matches no user
- **THEN** the response omits that id and does not fail

### Requirement: People lookup rejects hidden rooms and invalid input
A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A missing `ids`, more than 50 ids, an empty or duplicate id MUST produce `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see room `r2` requests its people
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

#### Scenario: Too many ids
- **WHEN** the caller requests 51 ids
- **THEN** the system responds with `422` and `VALIDATION_FAILED`
