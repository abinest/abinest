# workspace-rooms Spec Delta

## ADDED Requirements

### Requirement: Signed-in caller searches users with private-room context
A signed-in caller MUST be able to search all registered users through `GET /rooms/private?search=<value>`. The `search` query MUST be trimmed and contain 2 to 120 characters. When the value exactly equals a user id, the result MUST contain only that user. Otherwise the system MUST match name or email case-insensitively, MUST exclude the caller, MUST return at most 20 results, and MUST order results by name with null names last, then email, then id. Each result MUST contain `user` with public fields `id`, `email`, `name`, and `avatarUpdatedAt`, plus `room` containing the caller-visible `PRIVATE` room for that exact unordered pair or null when none exists. A hidden room MUST still be returned with the caller's current `hiddenAt`. If historical duplicate rooms exist for a pair, `room` MUST be the room with the greatest `updatedAt`, breaking a tie by id descending. Search MUST NOT create or update a room, participant, hidden state, read cursor, or message. An invalid query MUST produce `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Caller searches by name
- **WHEN** a signed-in caller searches with `search=ada`
- **THEN** the response contains at most 20 other users whose name or email contains `ada`, each paired with its existing private room or null

#### Scenario: Exact id lookup returns one user
- **WHEN** the search value exactly equals another registered user's id
- **THEN** the response contains only that user and their existing private room with the caller or null

#### Scenario: Hidden room is returned without restoration
- **WHEN** the caller searches for a user whose private room is hidden for the caller
- **THEN** the result contains that room with `hiddenAt` set and no participant row is changed

#### Scenario: Search excludes the caller
- **WHEN** the caller's own name, email, or id matches the search value
- **THEN** the caller is absent from the response

#### Scenario: Search has no write side effects
- **WHEN** a valid search returns users with and without private rooms
- **THEN** no room, participant, hidden state, read cursor, or message is created or changed

#### Scenario: Short search is rejected
- **WHEN** the trimmed search value has fewer than two characters
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

## MODIFIED Requirements

### Requirement: Signed-in caller opens or reuses a private room
A signed-in caller MUST be able to idempotently open a `PRIVATE` room with exactly one other user through `PUT /rooms/private/:userId`. The request MUST NOT require or accept a body containing a user id, name, slug, or kind. The target MUST be an existing user other than the caller. A missing target MUST produce `404` and `USER_NOT_FOUND`; the caller's own id MUST produce `422` and `VALIDATION_FAILED`; either rejection MUST leave rooms and participants unchanged. A request without a valid session MUST be rejected with `401`.

The operation MUST treat caller and target as an unordered pair and MUST serialize concurrent room resolution for that pair. After serialization it MUST check again for an exact two-participant `PRIVATE` room. If one exists, it MUST reuse that room and MUST NOT create another room or participant. If historical duplicate rooms already exist, it MUST reuse the room with the greatest `updatedAt`, breaking a tie by id descending, and MUST NOT merge or delete duplicates. If no room exists, the operation MUST create one `Room` with kind `PRIVATE` and null `workspaceId`, plus exactly two `RoomParticipant` rows with role `MEMBER` and `lastReadSequence` zero. The caller's new participant MUST have `hiddenAt` null and the target's new participant MUST have `hiddenAt` set to the creation time. Concurrent opens for a pair with no prior room MUST commit at most one new room for that pair.

Opening an existing room MUST clear only the caller's `hiddenAt` when it is set. It MUST NOT change the target's hidden state, either participant's read cursor, or any message. The response MUST be the resulting caller-visible room. Adding or removing a participant on a `PRIVATE` room MUST remain rejected with `409` and `ROOM_KIND_INVALID`.

This change MUST NOT add or alter a Prisma model, field, enum, relation, index, uniqueness constraint, nullability, default, or cascade. It MUST NOT create a migration or backfill, and it MUST NOT clean up historical duplicate rooms.

#### Scenario: First open creates two participants
- **WHEN** user A opens a private room with user B and none exists
- **THEN** the system persists one `PRIVATE` room with A visible, B hidden, and exactly two member participant rows, and returns that room

#### Scenario: Second open reuses the room
- **WHEN** user B later opens a private room with user A
- **THEN** the same room is returned, B's hidden state is cleared, and no room or participant is added

#### Scenario: Target independently opens the empty room
- **WHEN** B deliberately opens the room that A created while B was hidden
- **THEN** B's hidden state is cleared and both users can list the same empty room

#### Scenario: Concurrent opposite opens create one room
- **WHEN** users A and B concurrently open a private room with each other while none exists
- **THEN** both responses identify the same room and only two participant rows are created

#### Scenario: Reopen preserves the peer state
- **WHEN** the caller reopens an existing room that the peer has hidden
- **THEN** only the caller's `hiddenAt` is cleared and the peer's hidden and read state remain unchanged

#### Scenario: Self target is rejected
- **WHEN** a signed-in caller uses their own id in the path
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and creates no room

#### Scenario: Unknown target
- **WHEN** a signed-in caller uses an unknown user id in the path
- **THEN** the system responds with `404` and `USER_NOT_FOUND` and creates no room

#### Scenario: Cannot add a third participant
- **WHEN** a participant tries to add another user to a private room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and the participant count stays two

#### Scenario: Database schema stays unchanged
- **WHEN** this change is applied
- **THEN** no Prisma schema change, migration, data backfill, or duplicate-room cleanup is produced

### Requirement: Directory exposes order and archive state
`GET /directory` MUST return each project's workspaces ordered by `position` ascending. Each workspace item MUST include its non-negative `position`. Each `ANNOUNCEMENT` or `CHAT` room item MUST include `archivedAt` as an ISO timestamp or null, and `position` as a non-negative integer or null. Rooms whose `archivedAt` is null MUST appear before rooms whose `archivedAt` is set, and those active rooms MUST be ordered by `position` ascending. Archived rooms of one workspace MUST be ordered by `archivedAt` ascending. An archived room MUST still be present for every project member. `PRIVATE` and `GROUP` items MUST include `archivedAt` null and MUST NOT include a numeric `position`. Private rooms MUST be ordered by `Room.updatedAt` descending, breaking ties by id descending, so the most recently active private room is first. Group-room relative order MUST stay unchanged by workspace or room reorder.

#### Scenario: Active rooms precede archived rooms
- **WHEN** a member reads the directory and one workspace has an active room at position `0` and an older archived room
- **THEN** the active room appears first with a numeric position and null `archivedAt`, and the archived room follows with null `position` and `archivedAt` set

#### Scenario: Member still receives an archived room
- **WHEN** a `MEMBER` reads the directory for a project whose room was archived
- **THEN** that room is present with `archivedAt` set

#### Scenario: Most recently active private room is first
- **WHEN** the caller participates in two private rooms whose `updatedAt` values differ
- **THEN** the directory lists the private room with the greater `updatedAt` first

#### Scenario: Workspace reorder does not affect direct rooms
- **WHEN** a project admin reorders workspaces or workspace rooms
- **THEN** the relative order of private rooms continues to follow private-room activity
