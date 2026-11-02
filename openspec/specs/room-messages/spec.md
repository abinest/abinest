# room-messages Specification

## Purpose

Giriş yapmış kullanıcının yetkili olduğu odada duyuru kökü, duyuru cevabı veya düz sohbet mesajı yazmasını ve imleçli sayfa olarak okumasını tanımlar.

## Requirements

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

### Requirement: Authorized caller lists replies under an announcement
A signed-in caller who can see an `ANNOUNCEMENT` room MUST be able to list replies of one root in that room as a cursor page, default `createdAt` ascending when no sort is given. Each reply MUST have that root's id as `parentId`, empty `title`, and the author's public user. A `parentId` that is not a root in that room, or a root in another room, MUST produce `404` and `MESSAGE_NOT_FOUND`. Listing replies for a message in a `CHAT`, `PRIVATE`, or `GROUP` room MUST produce `409` and `ROOM_KIND_INVALID`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`.

#### Scenario: Replies under a root
- **WHEN** a project member lists replies of an announcement root that has two replies
- **THEN** the page contains those two replies in `createdAt` ascending order

#### Scenario: Unknown root
- **WHEN** a project member lists replies of an id that is not a root in that room
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND`

### Requirement: Project member posts a chat message
A caller who has a membership on the project MUST be able to post a message in a `CHAT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and MUST NOT include `title` or `parentId`. A successful post MUST persist `parentId` empty and `title` empty, MUST return the message including the author, and MUST leave other rooms unchanged. A missing, blank, or over-length `body` MUST be rejected with `422` and `VALIDATION_FAILED`. A post to a `CHAT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member posts in Dev Chat
- **WHEN** a project member submits body `merhaba` to a `CHAT` room
- **THEN** the system persists one message with empty `title` and empty `parentId` and returns it

#### Scenario: Title is rejected on chat
- **WHEN** a project member includes `title` when posting to a `CHAT` room
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not persist a message

#### Scenario: Archived chat rejects a post
- **WHEN** a project member submits body `merhaba` to a `CHAT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Project member posts an announcement root
A caller who has a membership on the project MUST be able to post a root in an `ANNOUNCEMENT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `title` of 1 to 120 characters and MAY include a trimmed `body` of at most 4000 characters. An omitted or blank `body` MUST be stored as an empty string. `parentId` MUST NOT be present. A successful post MUST persist `parentId` empty and MUST return the root. A missing or blank title MUST be rejected with `422` and `VALIDATION_FAILED`. A post to an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`.

#### Scenario: Member posts a lunch announcement
- **WHEN** a project member submits title `Ogle yemegi` and a body to an `ANNOUNCEMENT` room
- **THEN** the system persists a root with that title and body and empty `parentId`

#### Scenario: Title-only root
- **WHEN** a project member submits only a title
- **THEN** the stored `body` is an empty string and `parentId` is empty

#### Scenario: Chat room rejects a title
- **WHEN** a project member posts a title without using an `ANNOUNCEMENT` room
- **THEN** the system does not persist an announcement root

#### Scenario: Archived thread room rejects a root
- **WHEN** a project member submits a title to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Project member replies to an announcement
A caller who has a membership on the project MUST be able to reply to a root in the same `ANNOUNCEMENT` room when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and a `parentId` that is that root's id. `title` MUST NOT be present. A successful reply MUST persist empty `title` and MUST return the reply. A `parentId` that is a reply, a root in another room, or unknown MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. Posting a `parentId` to a `CHAT`, `PRIVATE`, or `GROUP` room MUST produce `409` and `ROOM_KIND_INVALID`. A reply in an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`.

#### Scenario: Member replies to a root
- **WHEN** a project member submits body `ben de gelirim` and the root id as `parentId`
- **THEN** the system persists a reply under that root

#### Scenario: Reply to a reply is rejected
- **WHEN** a project member uses another reply's id as `parentId`
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Parent on a chat room is rejected
- **WHEN** a project member includes `parentId` when posting to a `CHAT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and does not persist a message

#### Scenario: Archived thread room rejects a reply
- **WHEN** a project member submits a body and a root id to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Private or group participant posts a chat message
A caller who has a `RoomParticipant` row on a `PRIVATE` or `GROUP` room MUST be able to post a message there with the same body rules as a `CHAT` room (trimmed `body` 1 to 4000, no `title`, no `parentId`). A caller without a participant row MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT persist a message.

#### Scenario: Participant posts in a private room
- **WHEN** one participant of a `PRIVATE` room submits body `selam`
- **THEN** the system persists the message in that room

#### Scenario: Non-participant cannot post
- **WHEN** a signed-in user who is not a participant posts to that private room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and no message is persisted

### Requirement: Messages are not edited or deleted
The system MUST NOT expose an operation that changes a stored message's `title`, `body`, or `parentId` after create, and MUST NOT expose an operation that deletes a message except by deleting its room or workspace. A client that sends a patch or delete for a message id MUST NOT change that row.

#### Scenario: No message update
- **WHEN** a client looks for an operation that edits a message body
- **THEN** no such operation exists and the stored body is unchanged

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

### Requirement: Message create validates mentions and persists MessageMention rows
Every successful message create path (chat, private, group, announcement root with a non-empty body, and announcement reply) MUST parse mention tokens from the stored `body`, reject invalid targets with `422` and `MENTION_INVALID` without persisting the message, and on success MUST persist the corresponding `MessageMention` rows in the same transaction as the message. An announcement root whose body is empty MUST NOT create mention rows. Mention token shape, participant and self rules, `@everyone` indexing, and notification fan-out MUST follow the `message-mentions` capability. Create responses and list items MUST continue to expose `body` as the stored markdown string including mention tokens; they MUST NOT be required to embed a separate mentions array.

#### Scenario: Chat post with a valid mention indexes the user
- **WHEN** a project member posts to a `CHAT` room a body that mentions another room participant
- **THEN** the message is persisted and one `USER` `MessageMention` row exists for that participant

#### Scenario: Invalid mention blocks chat create
- **WHEN** a project member posts to a `CHAT` room a body that mentions a user who is not a participant of that room
- **THEN** the system responds with `422` and `MENTION_INVALID` and no message is persisted

#### Scenario: Private post with everyone indexes once
- **WHEN** a private-room participant posts a body containing `@everyone`
- **THEN** the message is persisted and exactly one `EVERYONE` `MessageMention` row exists for that message

#### Scenario: Empty announcement body has no mentions
- **WHEN** a project member posts an announcement root with a title and an empty body
- **THEN** the root is persisted and no `MessageMention` row is created for it

### Requirement: Authorized caller reads one message by id
A signed-in caller MUST be able to read one message by id. A successful response MUST be that message in the same shape as a list item (`id`, `roomId`, `parentId`, `title`, `body`, `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, author, mentions). The caller MUST be able to see the message's room under the same visibility rules as a room read. An unknown id MUST produce `404` and `MESSAGE_NOT_FOUND`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT receive the message body. A request without a valid session MUST be rejected with `401`. This read MUST NOT change stored rows.

#### Scenario: Member reads a chat message
- **WHEN** a project member requests a message that exists in a `CHAT` room they can see
- **THEN** the response is that message including its `roomId` and empty `parentId`

#### Scenario: Member reads a thread reply
- **WHEN** a project member requests a reply in an `ANNOUNCEMENT` room they can see
- **THEN** the response is that reply including its `roomId` and the root id as `parentId`

#### Scenario: Unknown id
- **WHEN** a signed-in user requests a message id that does not exist
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND`

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see a private room requests a message in that room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and does not return the message

#### Scenario: No session
- **WHEN** a request reads a message without a valid session
- **THEN** the system responds with `401`
