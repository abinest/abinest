# Spec Delta

## MODIFIED Requirements

### Requirement: Grouped search endpoint

The system SHALL expose one authenticated `GET /search` endpoint that accepts a trimmed query string and returns related people, rooms, and messages in a single response with separate `people`, `rooms`, and `messages` sections. Each section SHALL include `items` and an opaque `nextCursor` (or null). The endpoint SHALL reject unauthenticated requests. Queries shorter than 3 characters after trim SHALL return empty sections without executing fuzzy matching.

#### Scenario: Authenticated grouped search

- **WHEN** an authenticated user requests `GET /search` with a trimmed query of at least 3 characters
- **THEN** the response includes `people`, `rooms`, and `messages` sections, each with `items` and `nextCursor`

#### Scenario: Short query returns empty groups

- **WHEN** an authenticated user requests `GET /search` with a trimmed query shorter than 3 characters
- **THEN** all three sections return empty `items` and null `nextCursor` without running fuzzy search

#### Scenario: Unauthenticated search is rejected

- **WHEN** an unauthenticated client requests `GET /search`
- **THEN** the request is rejected with the standard unauthorized response

### Requirement: People results

The people section SHALL return other registered users whose name or email fuzzy-matches the query via PostgreSQL trigram similarity. The current user SHALL be excluded. Results SHALL be ordered by relevance with a deterministic tie-breaker. Each item SHALL include the identifiers and display fields needed to identify that user, plus `privateRoomId` set to the caller-visible `PRIVATE` room id for that exact unordered pair or null when none exists. A hidden private room SHALL still be returned as `privateRoomId` and SHALL NOT be restored by search. If historical duplicate private rooms exist for a pair, `privateRoomId` SHALL be the room with the greatest `updatedAt`, breaking a tie by id descending. Search SHALL NOT create or update a room, participant, hidden state, read cursor, or message.

#### Scenario: Fuzzy people match

- **WHEN** an authenticated user searches with a query that trigram-matches another user’s name or email
- **THEN** that user appears in the `people.items` list with id, display fields, and `privateRoomId`

#### Scenario: Existing private room id is returned

- **WHEN** the caller already has a `PRIVATE` room with a matching user
- **THEN** that people item’s `privateRoomId` is that room’s id

#### Scenario: Hidden private room id is returned without restoration

- **WHEN** the caller’s private room with a matching user has `hiddenAt` set
- **THEN** that people item’s `privateRoomId` is that room’s id and no participant row is changed

#### Scenario: Missing private room is null

- **WHEN** a matching user has no `PRIVATE` room with the caller
- **THEN** that people item’s `privateRoomId` is null

#### Scenario: Self excluded

- **WHEN** the authenticated user’s own name or email would match the query
- **THEN** that user is not included in `people.items`

#### Scenario: People search has no write side effects

- **WHEN** a valid search returns people with and without private rooms
- **THEN** no room, participant, hidden state, read cursor, or message is created or changed

### Requirement: Independent group pagination

The endpoint SHALL accept independent limit and cursor parameters for people, rooms, and messages. Supplying a group’s `nextCursor` SHALL return the next page for that group. The client SHALL be able to request a zero or omitted limit for a group to skip fetching that group’s items on a load-more request for another group. Cursors SHALL be opaque and server-validated.

#### Scenario: People load more

- **WHEN** the client calls `GET /search` with the previous `people.nextCursor` and rooms and messages limits of zero
- **THEN** `people.items` contains the next people page and `rooms.items` and `messages.items` are empty

#### Scenario: Rooms load more

- **WHEN** the client calls `GET /search` with the previous `rooms.nextCursor` and people and messages limits of zero
- **THEN** `rooms.items` contains the next rooms page and `people.items` and `messages.items` are empty

#### Scenario: Messages load more

- **WHEN** the client calls `GET /search` with the previous `messages.nextCursor` and people and rooms limits of zero
- **THEN** `messages.items` contains the next messages page and `people.items` and `rooms.items` are empty

#### Scenario: Invalid cursor

- **WHEN** the client supplies a tampered or invalid group cursor
- **THEN** the server rejects the cursor or returns an empty page for that group according to the API’s established cursor-error pattern

### Requirement: Trigram database contract

The system SHALL enable PostgreSQL `pg_trgm` and create GIN trigram indexes on `User.name`, `User.email`, `Message.title`, `Message.body`, and `Room.name`. The system SHALL NOT add model fields, enums, relations, uniqueness constraints, nullability changes, defaults, cascades, stored search columns, or data backfills. A migration that only adds the `Room.name` index SHALL be create-only generated SQL and SHALL NOT add `CREATE EXTENSION IF NOT EXISTS pg_trgm;` because that extension is already enabled.

#### Scenario: Extension and indexes present

- **WHEN** the search migrations are applied
- **THEN** `pg_trgm` is available and the five GIN trigram indexes exist, including `Room.name`

#### Scenario: Rooms-name migration has no extension statement

- **WHEN** the create-only migration that adds the `Room.name` GIN index is generated
- **THEN** that migration SQL does not contain `CREATE EXTENSION`

#### Scenario: No schema field drift

- **WHEN** the search change is implemented
- **THEN** Prisma models gain no new persisted columns or relations solely for search

## ADDED Requirements

### Requirement: Room results and authorization

The rooms section SHALL return `ANNOUNCEMENT`, `CHAT`, and `GROUP` rooms whose name fuzzy-matches the query via PostgreSQL trigram similarity, but ONLY rooms the caller can currently read under the same visibility rules as the rooms module (including readable archived workspace rooms and readable hidden group rooms). `PRIVATE` rooms SHALL NOT appear in `rooms.items`. Results SHALL be ordered by relevance with a deterministic tie-breaker. Each item SHALL include `id`, `name`, `kind`, and `archivedAt` (`null` when the room is not archived). Search SHALL NOT create, archive, restore, hide, or unhide a room.

#### Scenario: Readable named room match

- **WHEN** an authenticated user searches and a readable `ANNOUNCEMENT`, `CHAT`, or `GROUP` room name trigram-matches the query
- **THEN** that room appears in `rooms.items` with `id`, `name`, `kind`, and `archivedAt`

#### Scenario: Private rooms excluded from rooms

- **WHEN** the caller has a readable `PRIVATE` room whose stored name or peer would match the query
- **THEN** that room does not appear in `rooms.items`

#### Scenario: Inaccessible rooms excluded

- **WHEN** a matching room exists that the caller cannot currently read
- **THEN** that room does not appear in `rooms.items`

#### Scenario: Archived or hidden readable rooms included

- **WHEN** a matching archived workspace room or hidden group room is still readable under current room-access rules
- **THEN** that room may appear in `rooms.items` with its current `archivedAt`

#### Scenario: Room search has no write side effects

- **WHEN** a valid search returns archived or hidden matching rooms
- **THEN** no room archive, hidden, or participant state is changed
