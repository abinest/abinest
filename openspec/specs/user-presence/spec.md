# user-presence Specification

## Purpose

Persists a signed-in user's chosen availability, computes the public status other callers may see, and delivers that status live to identity surfaces without leaking an invisible preference.

## Requirements

### Requirement: User schema records required availability
The Prisma schema MUST add a `UserAvailability` enum with exactly the values `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, and `INVISIBLE`. The Prisma `User` model MUST gain a required `availability` field of that enum with default `AVAILABLE`. The field MUST NOT be nullable. The schema MUST NOT add `lastSeenAt`, a presence table, a status-history table, or an index solely for availability. Existing `User` fields, indexes, relations, and cascades MUST remain unchanged except for this added field. Database schema changes MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. The generated migration MUST leave existing user rows with `AVAILABLE` and MUST make the column `NOT NULL` with default `AVAILABLE`. Local and development environments MUST apply the schema by hard-resetting the database rather than preserving historical null availability.

#### Scenario: New column shape
- **WHEN** the schema is applied
- **THEN** `users` has a non-null `availability` column whose default is `AVAILABLE` and there is no `lastSeenAt` column

#### Scenario: Existing users receive the default
- **WHEN** the schema is applied on a database that already has user rows
- **THEN** every existing user row has `availability` `AVAILABLE`

#### Scenario: New user starts available
- **WHEN** a caller registers a new user
- **THEN** the stored availability is `AVAILABLE`

### Requirement: Public status is computed from occupancy and preference
The status other callers MAY observe MUST be one of `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, or `OFFLINE`. It MUST NOT be `INVISIBLE`. Computation MUST be: if the stored availability is `INVISIBLE`, the public status is `OFFLINE`; else if the user has no remaining authenticated real-time connection after a 15-second grace from the last remaining disconnect, the public status is `OFFLINE`; else the public status is the stored availability. Occupancy MUST count authenticated connections for that user, including multiple tabs and devices. `DO_NOT_DISTURB` MUST NOT change notification delivery. `AWAY` MUST NOT be assigned automatically from idle time, hidden documents, or missing pointer activity.

#### Scenario: Connected available user is available
- **WHEN** a user whose stored availability is `AVAILABLE` has at least one authenticated real-time connection
- **THEN** other callers who watch that user receive public status `AVAILABLE`

#### Scenario: Invisible user appears offline
- **WHEN** a user whose stored availability is `INVISIBLE` has an authenticated real-time connection
- **THEN** other callers who watch that user receive public status `OFFLINE` and MUST NOT receive `INVISIBLE`

#### Scenario: Last connection grace
- **WHEN** a user's last authenticated connection closes and the stored availability is `AVAILABLE`
- **THEN** watchers keep `AVAILABLE` for 15 seconds and then receive `OFFLINE` unless a new authenticated connection for that user arrives during the grace

#### Scenario: Second tab keeps occupancy
- **WHEN** one of two authenticated connections for the same user closes
- **THEN** watchers MUST NOT receive `OFFLINE` because of that close

#### Scenario: Do not disturb stays visual
- **WHEN** a user whose stored availability is `DO_NOT_DISTURB` is connected and another user mentions them
- **THEN** mention notification delivery follows the existing notification rules and is not suppressed by that availability

### Requirement: Caller watches visible users for public status
An authenticated real-time connection MUST be able to replace its presence watch set by sending a list of user ids. The server MUST accept at most 200 unique ids, MUST ignore duplicates, and MUST treat an empty list as clearing the watch set. A list longer than 200 unique ids MUST be rejected without changing the previous watch set. The successful acknowledgement MUST contain one public status for every requested id. An unknown id MUST appear as `OFFLINE`. The watch MUST NOT require a shared project, a shared room, or an admin role. HTTP user, directory, search, mention, and membership payloads MUST NOT include public status or stored availability for another user.

#### Scenario: Watch snapshot
- **WHEN** a signed-in caller watches two connected users whose stored availability is `BUSY` and `AWAY`
- **THEN** the acknowledgement includes those ids with public status `BUSY` and `AWAY`

#### Scenario: Watch replaces the previous set
- **WHEN** a caller who was watching user A sends a watch list that contains only user B
- **THEN** later public updates for A are not delivered on that connection and B's snapshot is returned

#### Scenario: Oversized watch is rejected
- **WHEN** a caller sends 201 unique user ids
- **THEN** the watch is rejected and the previous watch set is unchanged

#### Scenario: HTTP payloads omit others' status
- **WHEN** a signed-in caller reads a directory, a private-user search, a mention candidate list, a Spotlight people page, an admin user, or a project member
- **THEN** those HTTP bodies do not include `availability` or a public status field for another user

### Requirement: Watchers receive live public status updates
After occupancy or stored availability changes the computed public status, every authenticated connection currently watching that user MUST receive one `presence.updated` event containing the user id and the new public status. The event MUST NOT include `INVISIBLE`. A transaction that rolls back MUST emit no status event. Events received more than once MUST remain idempotent by user id and status. After a real-time connection is newly established or re-established, the panel MUST send its current watch set again before treating locally remembered public statuses as authoritative.

#### Scenario: Preference change fans out
- **WHEN** a connected user changes stored availability from `AVAILABLE` to `BUSY`
- **THEN** each watcher receives `presence.updated` with that user id and `BUSY`

#### Scenario: Invisible change reports offline
- **WHEN** a connected user changes stored availability to `INVISIBLE`
- **THEN** each watcher receives `presence.updated` with `OFFLINE` and MUST NOT receive `INVISIBLE`

#### Scenario: Missed update recovers on reconnect
- **WHEN** a watcher reconnects after missing a public status event
- **THEN** re-watching returns the current public snapshot for those ids

### Requirement: Caller receives own availability on the personal channel
When a stored availability write commits, every authenticated connection for that caller MUST receive one personal event containing the raw availability, including `INVISIBLE`. Other users' connections MUST NOT receive that raw preference. The panel MUST use that personal event and `GET /auth/me` for the account-menu selection, not the public status computed for watchers.

#### Scenario: Other device sees the new preference
- **WHEN** the caller sets `AWAY` on one connected device
- **THEN** another connected device for that caller receives the raw `AWAY` preference

#### Scenario: Invisible is not broadcast as itself
- **WHEN** the caller sets `INVISIBLE`
- **THEN** the caller's connections receive raw `INVISIBLE` and other watchers receive public `OFFLINE`

### Requirement: Identity surfaces share one status indicator
The panel MUST render public status through one shared indicator. Compact identity rows MUST show a status dot whose accessible name is the active-locale label for that public status. Headers and detail copy MUST also show that localized text. The indicator MUST distinguish `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, and `OFFLINE` visually without using color alone. Inline message body mention tags MUST NOT show the indicator. Until a snapshot arrives for an id the panel is watching, the indicator MUST present `OFFLINE` rather than an empty or unknown state.

#### Scenario: Compact row names the status
- **WHEN** a Direct row shows a peer whose public status is `BUSY`
- **THEN** the row includes a status indicator whose accessible name is the localized Busy label

#### Scenario: Header shows text
- **WHEN** a private-room header shows a peer whose public status is `AVAILABLE`
- **THEN** the header shows the localized Available text in addition to the compact indicator

#### Scenario: Inline mention stays plain
- **WHEN** a confirmed message body contains a user mention tag
- **THEN** that tag does not show a presence indicator

