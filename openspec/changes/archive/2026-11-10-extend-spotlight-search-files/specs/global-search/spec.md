# Spec Delta

## MODIFIED Requirements

### Requirement: Grouped search endpoint

The system SHALL expose one authenticated `GET /search` endpoint that accepts a trimmed query string and returns related people, rooms, messages, and files in a single response with separate `people`, `rooms`, `messages`, and `files` sections. Each section SHALL include `items` and an opaque `nextCursor` (or null). The endpoint SHALL reject unauthenticated requests. Queries shorter than 3 characters after trim SHALL return empty sections without executing fuzzy matching.

#### Scenario: Authenticated grouped search

- **WHEN** an authenticated user requests `GET /search` with a trimmed query of at least 3 characters
- **THEN** the response includes `people`, `rooms`, `messages`, and `files` sections, each with `items` and `nextCursor`

#### Scenario: Short query returns empty groups

- **WHEN** an authenticated user requests `GET /search` with a trimmed query shorter than 3 characters
- **THEN** all four sections return empty `items` and null `nextCursor` without running fuzzy search

#### Scenario: Unauthenticated search is rejected

- **WHEN** an unauthenticated client requests `GET /search`
- **THEN** the request is rejected with the standard unauthorized response

### Requirement: Independent group pagination

The endpoint SHALL accept independent limit and cursor parameters for people, rooms, messages, and files. Supplying a group’s `nextCursor` SHALL return the next page for that group. The client SHALL be able to request a zero or omitted limit for a group to skip fetching that group’s items on a load-more request for another group. Cursors SHALL be opaque and server-validated.

#### Scenario: People load more

- **WHEN** the client calls `GET /search` with the previous `people.nextCursor` and rooms, messages, and files limits of zero
- **THEN** `people.items` contains the next people page and `rooms.items`, `messages.items`, and `files.items` are empty

#### Scenario: Rooms load more

- **WHEN** the client calls `GET /search` with the previous `rooms.nextCursor` and people, messages, and files limits of zero
- **THEN** `rooms.items` contains the next rooms page and `people.items`, `messages.items`, and `files.items` are empty

#### Scenario: Messages load more

- **WHEN** the client calls `GET /search` with the previous `messages.nextCursor` and people, rooms, and files limits of zero
- **THEN** `messages.items` contains the next messages page and `people.items`, `rooms.items`, and `files.items` are empty

#### Scenario: Files load more

- **WHEN** the client calls `GET /search` with the previous `files.nextCursor` and people, rooms, and messages limits of zero
- **THEN** `files.items` contains the next files page and `people.items`, `rooms.items`, and `messages.items` are empty

#### Scenario: Invalid cursor

- **WHEN** the client supplies a tampered or invalid group cursor
- **THEN** the server rejects the cursor or returns an empty page for that group according to the API’s established cursor-error pattern

### Requirement: Trigram database contract

The system SHALL enable PostgreSQL `pg_trgm` and create GIN trigram indexes on `User.name`, `User.email`, `Message.title`, `Message.body`, `Room.name`, and `File.originalName`. The system SHALL NOT add model fields, enums, relations, uniqueness constraints, nullability changes, defaults, cascades, stored search columns, or data backfills. A migration that only adds the `File.originalName` index SHALL be create-only generated SQL and SHALL NOT add `CREATE EXTENSION IF NOT EXISTS pg_trgm;` because that extension is already enabled. That migration SHALL NOT add or drop any index other than the `File.originalName` GIN trigram index.

#### Scenario: Extension and indexes present

- **WHEN** the search migrations are applied
- **THEN** `pg_trgm` is available and the six GIN trigram indexes exist, including `File.originalName`

#### Scenario: File-name migration has no extension statement

- **WHEN** the create-only migration that adds the `File.originalName` GIN index is generated
- **THEN** that migration SQL does not contain `CREATE EXTENSION` and does not change any other index

#### Scenario: No schema field drift

- **WHEN** the search change is implemented
- **THEN** Prisma models gain no new persisted columns or relations solely for search

## ADDED Requirements

### Requirement: File results and authorization

The files section SHALL return files whose `originalName` fuzzy-matches the query via trigram similarity, but ONLY when that file has a `MessageAttachment` on a message in a room the caller can currently read under the same visibility rules as message search (including readable archived workspace rooms and readable hidden private/group rooms). A file with no `MessageAttachment` SHALL NOT appear. Results SHALL be ordered by relevance, and when scores tie by file id ascending. Each item SHALL include `id`, `originalName`, `messageId`, `preview`, and `room` with `id`, `name`, and `kind`. `messageId` SHALL be the id of the message that owns the attachment, including when that message is an announcement reply. `preview` SHALL be the announcement root title when the owning message is an announcement root. `preview` SHALL be that root's title when the owning message is an announcement reply. For a message in a `CHAT`, `PRIVATE`, or `GROUP` room, `preview` SHALL be the first line of the stored body, at most 80 characters, with an ellipsis when the line is longer. When that preview source is empty, `preview` SHALL be an empty string. The item SHALL NOT include `storageKey`, `uploadedById`, file bytes, or a storage URL. Search SHALL NOT create, update, or delete a file, attachment, message, or room. The uploader-only file metadata and content routes SHALL stay unchanged, and the system SHALL NOT add a route that lists files.

#### Scenario: Readable attachment name match

- **WHEN** an authenticated user searches and an attached file in a currently readable room has an `originalName` that trigram-matches the query
- **THEN** that file appears in `files.items` with `id`, `originalName`, `messageId`, `preview`, and `room`

#### Scenario: Unattached file excluded

- **WHEN** a file whose `originalName` matches the query has no `MessageAttachment`
- **THEN** that file does not appear in `files.items`

#### Scenario: Inaccessible room files excluded

- **WHEN** a matching attached file exists only in a room the caller cannot currently read
- **THEN** that file does not appear in `files.items`

#### Scenario: Archived or hidden readable rooms included

- **WHEN** a matching attached file exists in an archived workspace room or a hidden private/group room that the caller can still read under current room-access rules
- **THEN** that file may appear in `files.items`

#### Scenario: Announcement root preview is the title

- **WHEN** a matching file is attached to an announcement root
- **THEN** that item's `messageId` is the root id and `preview` is the root title

#### Scenario: Announcement reply preview is the root title

- **WHEN** a matching file is attached to an announcement reply
- **THEN** that item's `messageId` is the reply id and `preview` is the parent root title

#### Scenario: Chat preview is the truncated body

- **WHEN** a matching file is attached to a `CHAT`, `PRIVATE`, or `GROUP` message whose body first line is longer than 80 characters
- **THEN** `preview` is the first 80 characters of that line followed by an ellipsis

#### Scenario: Empty body preview is empty

- **WHEN** a matching file is attached to a `CHAT`, `PRIVATE`, or `GROUP` message whose trimmed body is empty
- **THEN** `preview` is an empty string

#### Scenario: File search has no write side effects

- **WHEN** a valid search returns file hits
- **THEN** no file, attachment, message, or room is created or changed

#### Scenario: File hit omits storage secrets

- **WHEN** a file appears in `files.items`
- **THEN** the item omits `storageKey`, `uploadedById`, file bytes, and any storage URL
