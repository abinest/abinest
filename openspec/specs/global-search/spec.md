# global-search Specification

## Purpose

Authenticated fuzzy search over related people and readable messages through one grouped API response, with authorization-safe filtering, relevance ranking, and independent per-group pagination for Spotlight.

## Requirements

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

### Requirement: Room results and authorization

The rooms section SHALL return `ANNOUNCEMENT`, `CHAT`, `GROUP`, and `PLUGIN` rooms whose name fuzzy-matches the query via PostgreSQL trigram similarity, but ONLY rooms the caller can currently read under the same visibility rules as the rooms module (including readable archived workspace rooms and readable hidden group rooms). `PRIVATE` rooms SHALL NOT appear in `rooms.items`. A `PLUGIN` room hidden under the `plugin-rooms` visibility rule SHALL NOT appear. Results SHALL be ordered by relevance with a deterministic tie-breaker. Each item SHALL include `id`, `name`, `kind`, `archivedAt` (`null` when the room is not archived), and `plugin` (`{ id, type }` for a `PLUGIN` room, otherwise `null`). Search SHALL NOT create, archive, restore, hide, or unhide a room.

#### Scenario: Readable named room match

- **WHEN** an authenticated user searches and a readable `ANNOUNCEMENT`, `CHAT`, or `GROUP` room name trigram-matches the query
- **THEN** that room appears in `rooms.items` with `id`, `name`, `kind`, `archivedAt`, and `plugin` null

#### Scenario: Visible plugin room match

- **WHEN** a project member searches `road` and that project has a room `Roadmap` of enabled `board-plugin`
- **THEN** that room appears in `rooms.items` with kind `PLUGIN` and `plugin` `{ id: "board-plugin", type: "board" }`

#### Scenario: Hidden plugin room excluded

- **WHEN** the same search runs after `board-plugin` is disabled
- **THEN** `Roadmap` does not appear in `rooms.items`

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

### Requirement: Spotlight people rows show public status
Each Spotlight people result MUST show the compact shared presence indicator for that user. Message results MUST NOT show a user presence indicator on the author. The dialog MUST watch the user ids currently listed in the people group while it is open with those results and MUST drop those ids from the watch set when the dialog closes, unless another visible surface still shows them.

#### Scenario: People hit shows status
- **WHEN** Spotlight lists a person whose public status is `BUSY`
- **THEN** that people row shows the compact Busy indicator

#### Scenario: Message hit has no people status
- **WHEN** Spotlight lists a matching message
- **THEN** that message row does not show a presence indicator for the author

### Requirement: Former members search retained history only
For a group the caller has left, message and file results MUST include only messages whose sequence is at most the caller's `leftSequence`. Its room context MUST use `nameAtLeave`. In the rooms section that group MUST be matched against and returned with `nameAtLeave` only, even when that name was derived, and MUST NOT match a later stored name.

#### Scenario: Later message is not found
- **WHEN** Bora searches for text posted after Bora left the group
- **THEN** no message or file result from that text is returned

#### Scenario: Earlier message is found
- **WHEN** Bora searches for text posted before Bora left
- **THEN** that message is returned with `nameAtLeave` as its room name

#### Scenario: Later rename is not searchable
- **WHEN** the group is renamed after Bora left and Bora searches the new name
- **THEN** the group is not in Bora's room results

#### Scenario: Left group is found by its retained name
- **WHEN** Bora searches the `nameAtLeave` of a left group
- **THEN** that group is in the room results

### Requirement: System messages are excluded from search
The messages section MUST NOT return messages whose `kind` is `SYSTEM`, including a `GROUP_RENAMED` message whose body matches the query. File results MUST NOT be affected because system messages have no attachments.

#### Scenario: Rename body does not match
- **WHEN** a participant searches `Release` and the only match is a `GROUP_RENAMED` message with body `Release`
- **THEN** `messages.items` is empty

### Requirement: Search room context uses the group display name
When a message or file result belongs to a `GROUP` room whose stored name is null, its room context name MUST be that group's derived display name for the caller. The rooms section MUST match a group only by its stored name, so an unnamed group MUST NOT appear in `rooms.items`.

#### Scenario: Message in an unnamed group
- **WHEN** Ada searches and a matching message is in an unnamed group with Bora and Cem
- **THEN** that item's room name is `Bora, Cem`

#### Scenario: Unnamed group is not a room result
- **WHEN** Ada searches `Bora` and an unnamed group's derived name contains `Bora`
- **THEN** that group does not appear in `rooms.items`
