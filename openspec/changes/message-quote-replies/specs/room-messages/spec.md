# Spec Delta

## ADDED Requirements

### Requirement: Chat quote reuses Message.parentId without a schema change
The Prisma `Message` model MUST keep its existing optional `parentId` field, its `MessageReplies` relation, its `parentId` index, and `onDelete: Cascade` on that foreign key. This change MUST NOT add a Prisma model, field, enum, index, uniqueness constraint, or cascade. This change MUST NOT produce a migration and MUST NOT backfill existing rows. Existing chat, private, and group messages whose `parentId` is empty MUST stay empty. After this change a `CHAT`, `PRIVATE`, or `GROUP` message MAY store a non-empty `parentId` that references another message in the same room. `id`, `roomId`, `authorId`, `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, and `editedAt` MUST keep their current nullability, defaults, uniqueness, indexes, and cascades.

#### Scenario: Schema is unchanged
- **WHEN** the Prisma schema for this change is inspected
- **THEN** `Message.parentId` remains optional, indexed, and cascading, and no new message column exists

#### Scenario: Existing chat rows stay unquoted
- **WHEN** this change is applied to a database that already has chat messages with empty `parentId`
- **THEN** those rows still have empty `parentId` and no backfill job runs

### Requirement: Project member quotes a chat message
A caller who can post in a `CHAT`, `PRIVATE`, or `GROUP` room whose `archivedAt` is null MUST be able to include an optional `parentId` with the same trimmed `body` rules as an unquoted post (`body` 1 to 4000, no `title`). A successful quote MUST persist that `parentId`, MUST persist empty `title`, MUST return the message with `replyTo` for that parent, and MUST NOT change the parent's `title`, `body`, `parentId`, `authorId`, `sequence`, `lastActivityAt`, `createdAt`, or `editedAt`. The parent MUST be a message in the same room; it MAY itself have a non-empty `parentId`. A `parentId` that is unknown, in another room, or empty MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. A quote in a room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message. Quoting MUST NOT create a notification of a new type and MUST NOT insert a mention token for the parent author. Mention tokens in the submitted `body` MUST follow the `message-mentions` capability.

#### Scenario: Member quotes another chat message
- **WHEN** a project member submits body `hangi dosya?` and the id of an existing message in the same `CHAT` room as `parentId`
- **THEN** the system persists one message with that `parentId`, empty `title`, and a `replyTo` for that parent, and the parent's `lastActivityAt` is unchanged

#### Scenario: Member quotes a quoted message
- **WHEN** a project member uses as `parentId` a chat message that itself has a non-empty `parentId`
- **THEN** the system persists the new message with that quoted message's id as `parentId` and `replyTo.id` is that quoted message, not its parent

#### Scenario: Member quotes their own message
- **WHEN** a project member submits a body and their own message id in that room as `parentId`
- **THEN** the system persists the quote

#### Scenario: Unknown parent is rejected
- **WHEN** a project member posts to a `CHAT` room with a `parentId` that does not exist
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Parent in another room is rejected
- **WHEN** a project member posts to a `CHAT` room with a `parentId` of a message in a different room
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Archived chat rejects a quote
- **WHEN** a project member submits a body and a parent id to a `CHAT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Message replyTo is a live quote preview
Every message in a list item, a get response, a create response, a patch response, and a real-time message payload MUST include `replyTo`. For a `CHAT`, `PRIVATE`, or `GROUP` message whose `parentId` is set, `replyTo` MUST be `{ id, author, bodyPreview }` where `id` is that parent, `author` is that parent's public user (`id`, `email`, `name`, `avatarUpdatedAt`), and `bodyPreview` is the first line of the parent's stored `body`, trimmed, at most 80 characters, with a trailing `…` when truncated. `replyTo` MUST reflect the parent as stored at read time, including after that parent was content-patched. For a message whose `parentId` is empty, and for every message in an `ANNOUNCEMENT` room, `replyTo` MUST be null. `replyTo` MUST NOT be persisted as its own column.

#### Scenario: Quoted chat item embeds the parent preview
- **WHEN** a project member lists a `CHAT` room that contains a message whose `parentId` is another message in that room
- **THEN** that item's `replyTo.id` is the parent, `replyTo.author` is the parent's author, and `replyTo.bodyPreview` is the first line of the parent's body

#### Scenario: Unquoted item has null replyTo
- **WHEN** a project member lists a chat message whose `parentId` is empty
- **THEN** that item's `replyTo` is null

#### Scenario: Announcement reply has null replyTo
- **WHEN** a project member reads an announcement reply whose `parentId` is the root
- **THEN** that item's `parentId` is the root id and `replyTo` is null

#### Scenario: Preview truncates a long first line
- **WHEN** the parent's stored body first line is longer than 80 characters
- **THEN** `replyTo.bodyPreview` is that line's first 80 characters followed by `…`

#### Scenario: Patched parent updates replyTo
- **WHEN** the quoted parent is content-patched and a caller then reads the quoting message
- **THEN** that quoting message's `replyTo.bodyPreview` matches the parent's new body

## MODIFIED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots), and the default order when no sort is given MUST be `lastActivityAt` descending. For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room, including messages whose `parentId` is set, and the default order when no sort is given MUST be `createdAt` descending. Each item MUST include id, room id, `parentId`, `title`, `body`, room-local `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, `editedAt`, `replyTo`, and the author's public user (`id`, `email`, `name`, `avatarUpdatedAt`). `editedAt` MUST be the last content-edit time, or null when the message has never been content-edited. `avatarUpdatedAt` MUST be an ISO datetime string when that author has an avatar, or null when they do not. The author object MUST NOT include avatar URLs or storage keys. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Chat page is a flat stream
- **WHEN** a project member lists messages in a `CHAT` room that has three messages
- **THEN** the page contains those three messages, newest `createdAt` first, each with a distinct increasing room sequence and empty `title`

#### Scenario: Chat page includes quoted messages
- **WHEN** a project member lists a `CHAT` room that has an unquoted message and a later message whose `parentId` is that unquoted message
- **THEN** the page contains both messages and the later item's `parentId` is the earlier message

#### Scenario: Announcement page is roots only
- **WHEN** a project member lists an `ANNOUNCEMENT` room whose older root received the latest reply
- **THEN** the page contains only roots and places that older root first by its newer `lastActivityAt`

#### Scenario: Private room hides from non-participants
- **WHEN** a signed-in user who is not a participant lists messages in a `PRIVATE` room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

#### Scenario: Edited item exposes editedAt
- **WHEN** a project member lists a room that contains a message whose body was patched
- **THEN** that item's `editedAt` is the patch time and an unpatched item's `editedAt` is null

#### Scenario: Author stamp when avatar exists
- **WHEN** a project member lists a message whose author has an avatar
- **THEN** that author's `avatarUpdatedAt` is a non-null datetime and the object omits avatar URLs

#### Scenario: Author stamp when no avatar
- **WHEN** a project member lists a message whose author has no avatar
- **THEN** that author's `avatarUpdatedAt` is null

### Requirement: Project member posts a chat message
A caller who has a membership on the project MUST be able to post a message in a `CHAT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and MUST NOT include `title`. The body MAY include a `parentId` under the chat-quote rules. A successful post without `parentId` MUST persist `parentId` empty and `title` empty, MUST return the message including the author and a null `replyTo`, and MUST leave other rooms unchanged. A missing, blank, or over-length `body` MUST be rejected with `422` and `VALIDATION_FAILED`. A post to a `CHAT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member posts in Dev Chat
- **WHEN** a project member submits body `merhaba` to a `CHAT` room
- **THEN** the system persists one message with empty `title` and empty `parentId` and returns it with `replyTo` null

#### Scenario: Title is rejected on chat
- **WHEN** a project member includes `title` when posting to a `CHAT` room
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not persist a message

#### Scenario: Archived chat rejects a post
- **WHEN** a project member submits body `merhaba` to a `CHAT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Project member replies to an announcement
A caller who has a membership on the project MUST be able to reply to a root in the same `ANNOUNCEMENT` room when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and a `parentId` that is that root's id. `title` MUST NOT be present. A successful reply MUST persist empty `title` and MUST return the reply with `replyTo` null. A `parentId` that is a reply, a root in another room, or unknown MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. A reply in an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`.

#### Scenario: Member replies to a root
- **WHEN** a project member submits body `ben de gelirim` and the root id as `parentId`
- **THEN** the system persists a reply under that root

#### Scenario: Reply to a reply is rejected
- **WHEN** a project member uses another reply's id as `parentId`
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Archived thread room rejects a reply
- **WHEN** a project member submits a body and a root id to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Private or group participant posts a chat message
A caller who has a `RoomParticipant` row on a `PRIVATE` or `GROUP` room MUST be able to post a message there with the same body rules as a `CHAT` room (trimmed `body` 1 to 4000, no `title`, optional `parentId` under the chat-quote rules). A caller without a participant row MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT persist a message.

#### Scenario: Participant posts in a private room
- **WHEN** one participant of a `PRIVATE` room submits body `selam`
- **THEN** the system persists the message in that room

#### Scenario: Participant quotes in a private room
- **WHEN** one participant of a `PRIVATE` room submits a body and another message in that room as `parentId`
- **THEN** the system persists the message with that `parentId`

#### Scenario: Non-participant cannot post
- **WHEN** a signed-in user who is not a participant posts to that private room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and no message is persisted

### Requirement: Authorized caller reads one message by id
A signed-in caller MUST be able to read one message by id. A successful response MUST be that message in the same shape as a list item (`id`, `roomId`, `parentId`, `title`, `body`, `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, `editedAt`, `replyTo`, author, mentions). The caller MUST be able to see the message's room under the same visibility rules as a room read. An unknown id MUST produce `404` and `MESSAGE_NOT_FOUND`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT receive the message body. A request without a valid session MUST be rejected with `401`. This read MUST NOT change stored rows.

#### Scenario: Member reads a chat message
- **WHEN** a project member requests a message that exists in a `CHAT` room they can see
- **THEN** the response is that message including its `roomId` and empty `parentId`

#### Scenario: Member reads a quoted chat message
- **WHEN** a project member requests a `CHAT` message whose `parentId` is another message in that room
- **THEN** the response `parentId` is that parent and `replyTo.id` is that parent

#### Scenario: Member reads a thread reply
- **WHEN** a project member requests a reply in an `ANNOUNCEMENT` room they can see
- **THEN** the response is that reply including its `roomId`, the root id as `parentId`, and `replyTo` null

#### Scenario: Unknown id
- **WHEN** a signed-in user requests a message id that does not exist
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND`

#### Scenario: Hidden room
- **WHEN** a signed-in user who cannot see a private room requests a message in that room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and does not return the message

#### Scenario: No session
- **WHEN** a request reads a message without a valid session
- **THEN** the system responds with `401`

#### Scenario: Edited message includes editedAt
- **WHEN** a project member reads a message that has been content-patched
- **THEN** the response `editedAt` is that patch time
