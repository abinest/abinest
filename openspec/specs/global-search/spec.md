# global-search Specification

## Purpose

Authenticated fuzzy search over related people and readable messages through one grouped API response, with authorization-safe filtering, relevance ranking, and independent per-group pagination for Spotlight.

## Requirements

### Requirement: Grouped search endpoint

The system SHALL expose one authenticated `GET /search` endpoint that accepts a trimmed query string and returns related people and messages in a single response with separate `people` and `messages` sections. Each section SHALL include `items` and an opaque `nextCursor` (or null). The endpoint SHALL reject unauthenticated requests. Queries shorter than 3 characters after trim SHALL return empty sections without executing fuzzy matching.

#### Scenario: Authenticated grouped search

- **WHEN** an authenticated user requests `GET /search` with a trimmed query of at least 3 characters
- **THEN** the response includes both `people` and `messages` sections, each with `items` and `nextCursor`

#### Scenario: Short query returns empty groups

- **WHEN** an authenticated user requests `GET /search` with a trimmed query shorter than 3 characters
- **THEN** both sections return empty `items` and null `nextCursor` without running fuzzy search

#### Scenario: Unauthenticated search is rejected

- **WHEN** an unauthenticated client requests `GET /search`
- **THEN** the request is rejected with the standard unauthorized response

### Requirement: People results

The people section SHALL return other registered users whose name or email fuzzy-matches the query via PostgreSQL trigram similarity. The current user SHALL be excluded. Results SHALL be ordered by relevance with a deterministic tie-breaker. Each item SHALL include the identifiers and display fields needed to open a private room with that user.

#### Scenario: Fuzzy people match

- **WHEN** an authenticated user searches with a query that trigram-matches another user’s name or email
- **THEN** that user appears in the `people.items` list with id and display fields suitable for private-room open

#### Scenario: Self excluded

- **WHEN** the authenticated user’s own name or email would match the query
- **THEN** that user is not included in `people.items`

### Requirement: Message results and authorization

The messages section SHALL return messages whose title or body fuzzy-matches the query via trigram similarity, but ONLY from rooms the caller can currently read under the same visibility rules as the rooms module (including readable archived workspace rooms and readable hidden private/group rooms). Results SHALL be ordered by relevance; when scores tie, newer messages SHALL rank higher. Each item SHALL include message id, room context, a short body preview, and fields needed to navigate to `/rooms/:roomId/messages/:messageId`.

#### Scenario: Readable room message match

- **WHEN** an authenticated user searches and a message in a currently readable room matches the query
- **THEN** that message appears in `messages.items` with room context and a short preview

#### Scenario: Inaccessible room messages excluded

- **WHEN** a matching message exists only in a room the caller cannot currently read
- **THEN** that message does not appear in `messages.items`

#### Scenario: Archived or hidden readable rooms included

- **WHEN** a matching message exists in an archived workspace room or a hidden private/group room that the caller can still read under current room-access rules
- **THEN** that message may appear in `messages.items`

### Requirement: Independent group pagination

The endpoint SHALL accept independent limit and cursor parameters for people and messages. Supplying a group’s `nextCursor` SHALL return the next page for that group. The client SHALL be able to request a zero or omitted limit for a group to skip fetching that group’s items on a load-more request for the other group. Cursors SHALL be opaque and server-validated.

#### Scenario: People load more

- **WHEN** the client calls `GET /search` with the previous `people.nextCursor` and a messages limit of zero
- **THEN** `people.items` contains the next people page and `messages.items` is empty

#### Scenario: Messages load more

- **WHEN** the client calls `GET /search` with the previous `messages.nextCursor` and a people limit of zero
- **THEN** `messages.items` contains the next messages page and `people.items` is empty

#### Scenario: Invalid cursor

- **WHEN** the client supplies a tampered or invalid group cursor
- **THEN** the server rejects the cursor or returns an empty page for that group according to the API’s established cursor-error pattern

### Requirement: Trigram database contract

The system SHALL enable PostgreSQL `pg_trgm` and create GIN trigram indexes on `User.name`, `User.email`, `Message.title`, and `Message.body`. The change SHALL NOT add model fields, enums, relations, uniqueness constraints, nullability changes, defaults, cascades, stored search columns, or data backfills. A single documented migration-policy exception MAY add only `CREATE EXTENSION IF NOT EXISTS pg_trgm;` to the create-only generated migration.

#### Scenario: Extension and indexes present

- **WHEN** the search migration is applied
- **THEN** `pg_trgm` is available and the four GIN trigram indexes exist

#### Scenario: No schema field drift

- **WHEN** the search change is implemented
- **THEN** Prisma models gain no new persisted columns or relations solely for search
### Requirement: Spotlight people rows show public status
Each Spotlight people result MUST show the compact shared presence indicator for that user. Message results MUST NOT show a user presence indicator on the author. The dialog MUST watch the user ids currently listed in the people group while it is open with those results and MUST drop those ids from the watch set when the dialog closes, unless another visible surface still shows them.

#### Scenario: People hit shows status
- **WHEN** Spotlight lists a person whose public status is `BUSY`
- **THEN** that people row shows the compact Busy indicator

#### Scenario: Message hit has no people status
- **WHEN** Spotlight lists a matching message
- **THEN** that message row does not show a presence indicator for the author
