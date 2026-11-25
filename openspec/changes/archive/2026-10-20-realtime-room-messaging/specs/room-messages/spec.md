# Spec Delta

## MODIFIED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots), and the default order when no sort is given MUST be `lastActivityAt` descending. For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room, the default order when no sort is given MUST be `createdAt` descending, and those kinds MUST NOT persist a non-empty `parentId`. Each item MUST include id, room id, `parentId`, `title`, `body`, room-local `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, and the author's public user (`id`, `email`, `name`). A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Chat page is a flat stream
- **WHEN** a project member lists messages in a `CHAT` room that has three messages
- **THEN** the page contains those three messages, newest `createdAt` first, each with a distinct increasing room sequence, empty `parentId`, and empty `title`

#### Scenario: Announcement page is roots only
- **WHEN** a project member lists an `ANNOUNCEMENT` room whose older root received the latest reply
- **THEN** the page contains only roots and places that older root first by its newer `lastActivityAt`

#### Scenario: Private room hides from non-participants
- **WHEN** a signed-in user who is not a participant lists messages in a `PRIVATE` room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

## ADDED Requirements

### Requirement: Room and message sequence columns are persisted
The Prisma `Room` model MUST include a required `lastMessageSequence` integer field with default `0`. The Prisma `Message` model MUST include a required `sequence` integer field and a required `lastActivityAt` datetime field with no nullability. The database MUST enforce uniqueness of `(roomId, sequence)` on messages. The database MUST index messages by `(roomId, createdAt)` and by `(roomId, lastActivityAt)`. Existing message indexes on `parentId` and `authorId` and room indexes on `workspaceId` MUST remain. Creating a message MUST atomically increment that room's `lastMessageSequence` and store the resulting value as the message `sequence` inside the same transaction.

#### Scenario: Schema stores room and message sequences
- **WHEN** the Prisma schema for this change is generated
- **THEN** `Room.lastMessageSequence` defaults to `0`, `Message.sequence` and `Message.lastActivityAt` are required, and `(roomId, sequence)` is unique

#### Scenario: Concurrent creates still unique
- **WHEN** two callers concurrently create messages in the same room
- **THEN** both committed rows have distinct sequences under the unique constraint

### Requirement: Messages receive a monotonic room sequence
Every successfully committed root, reply, or flat message MUST receive a positive sequence that is greater than every previously committed message sequence in the same room. Two messages in one room MUST NOT have the same sequence. A failed or rolled-back create MUST NOT advance the committed room state. Message create responses, list responses, reply responses, and real-time message events MUST expose the same sequence for that message.

#### Scenario: Concurrent messages get distinct order
- **WHEN** two callers concurrently create messages in the same room
- **THEN** both committed messages have distinct sequences and their sequence order is stable in later reads

#### Scenario: Different rooms have independent sequences
- **WHEN** the first message is created in each of two rooms
- **THEN** each room may assign its own first sequence without depending on the other room

#### Scenario: Failed create does not publish sequence
- **WHEN** a message create transaction fails after requesting the next room sequence
- **THEN** no message or real-time event with that attempted sequence is visible

### Requirement: Announcement root activity follows replies
An announcement root's `lastActivityAt` MUST initially equal its creation time. Committing a reply MUST atomically set that root's `lastActivityAt` to the reply creation time. A reply MUST count as activity only for its own root and room. Changing activity metadata MUST NOT change the root's title, body, parent, author, or creation time.

#### Scenario: Reply moves an old thread
- **WHEN** a reply is committed under an announcement root older than another root
- **THEN** the replied root receives the newest activity time and appears above the less recently active root in the default list

#### Scenario: Reply does not affect another thread
- **WHEN** a reply is committed under root A
- **THEN** root B's activity time and content remain unchanged

#### Scenario: New root starts with its own activity time
- **WHEN** a project member creates an announcement root
- **THEN** its `lastActivityAt` equals its `createdAt`

### Requirement: Successful message commits emit after the transaction
Message creates MUST continue to use the HTTP create path. After the create transaction commits successfully, the system MUST emit the real-time message and unread events for that committed message. When the create transaction fails or rolls back, the system MUST NOT emit those events. The Prisma schema MUST NOT include a `RealtimeOutbox` model, `realtime_outbox` table, or `RealtimeOutboxKind` enum. Missed live events after a successful commit MUST be recoverable through reconnect and directory/message HTTP reads.

#### Scenario: Commit then emit
- **WHEN** a message create transaction commits
- **THEN** the HTTP response returns the message and the real-time fan-out for that message is attempted afterward

#### Scenario: Failed create emits nothing
- **WHEN** a message create transaction rolls back or throws
- **THEN** no real-time message or unread event for that attempt is emitted

#### Scenario: No outbox table
- **WHEN** the Prisma schema for this change is generated
- **THEN** it does not define `RealtimeOutbox` or `RealtimeOutboxKind`

### Requirement: Schema is applied by create-only migration and hard reset
Database schema changes for room/message sequence fields MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT include a data backfill of existing messages. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical rows.

#### Scenario: Migration is create-only
- **WHEN** the schema migration for this change is produced
- **THEN** it is generated by the create-only script and is not hand-edited

#### Scenario: No historical backfill
- **WHEN** this change is applied in a local or development environment
- **THEN** the database is hard-reset to the new schema and no message-sequence backfill job runs
