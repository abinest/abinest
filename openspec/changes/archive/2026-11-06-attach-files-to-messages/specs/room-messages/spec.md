# Spec Delta

## MODIFIED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots), and the default order when no sort is given MUST be `lastActivityAt` descending. For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room, including messages whose `parentId` is set, and the default order when no sort is given MUST be `createdAt` descending. Each item MUST include id, room id, `parentId`, `title`, `body`, room-local `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, `editedAt`, `replyTo`, `attachments`, and the author's public user (`id`, `email`, `name`, `avatarUpdatedAt`). `editedAt` MUST be the last content-edit time, or null when the message has never been content-edited. `avatarUpdatedAt` MUST be an ISO datetime string when that author has an avatar, or null when they do not. The author object MUST NOT include avatar URLs or storage keys. `attachments` MUST follow the `message-attachments` capability. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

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

#### Scenario: Item includes attachments
- **WHEN** a project member lists a message that has one attached file
- **THEN** that item's `attachments` has that file's metadata and omits `storageKey`

### Requirement: Project member posts a chat message
A caller who has a membership on the project MUST be able to post a message in a `CHAT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters, or a non-empty `fileIds` array under the `message-attachments` claim rules, and MUST NOT include `title`. The body MAY include a `parentId` under the chat-quote rules. A successful post without `parentId` MUST persist `parentId` empty and `title` empty, MUST return the message including the author, a null `replyTo`, and `attachments`, and MUST leave other rooms unchanged. A missing both a non-empty trimmed `body` and a non-empty `fileIds` array, or an over-length `body`, MUST be rejected with `422` and `VALIDATION_FAILED`. A post to a `CHAT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member posts in Dev Chat
- **WHEN** a project member submits body `merhaba` to a `CHAT` room
- **THEN** the system persists one message with empty `title` and empty `parentId` and returns it with `replyTo` null

#### Scenario: Title is rejected on chat
- **WHEN** a project member includes `title` when posting to a `CHAT` room
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not persist a message

#### Scenario: Archived chat rejects a post
- **WHEN** a project member submits body `merhaba` to a `CHAT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

#### Scenario: File-only chat post
- **WHEN** a project member submits an empty body and one claimable `fileId` to a `CHAT` room
- **THEN** the system persists one message with empty `body` and that attachment

### Requirement: Project member quotes a chat message
A caller who can post in a `CHAT`, `PRIVATE`, or `GROUP` room whose `archivedAt` is null MUST be able to include an optional `parentId` with the same body-or-files rules as an unquoted post (`body` 1 to 4000 or a non-empty `fileIds` array, no `title`). A successful quote MUST persist that `parentId`, MUST persist empty `title`, MUST return the message with `replyTo` for that parent, and MUST NOT change the parent's `title`, `body`, `parentId`, `authorId`, `sequence`, `lastActivityAt`, `createdAt`, or `editedAt`. The parent MUST be a message in the same room; it MAY itself have a non-empty `parentId`. A `parentId` that is unknown, in another room, or empty MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. A quote in a room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message. Quoting MUST NOT create a notification of a new type and MUST NOT insert a mention token for the parent author. Mention tokens in the submitted `body` MUST follow the `message-mentions` capability.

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

#### Scenario: File-only quote
- **WHEN** a project member submits an empty body, one claimable `fileId`, and a valid `parentId` in a `CHAT` room
- **THEN** the system persists the quote with that attachment

### Requirement: Project member replies to an announcement
A caller who has a membership on the project MUST be able to reply to a root in the same `ANNOUNCEMENT` room when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters or a non-empty `fileIds` array, and a `parentId` that is that root's id. `title` MUST NOT be present. A successful reply MUST persist empty `title` and MUST return the reply with `replyTo` null. A `parentId` that is a reply, a root in another room, or unknown MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. A reply in an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`.

#### Scenario: Member replies to a root
- **WHEN** a project member submits body `ben de gelirim` and the root id as `parentId`
- **THEN** the system persists a reply under that root

#### Scenario: Reply to a reply is rejected
- **WHEN** a project member uses another reply's id as `parentId`
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Archived thread room rejects a reply
- **WHEN** a project member submits a body and a root id to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

#### Scenario: File-only reply
- **WHEN** a project member submits an empty body, one claimable `fileId`, and the root id as `parentId`
- **THEN** the system persists a reply under that root with that attachment

### Requirement: Private or group participant posts a chat message
A caller who has a `RoomParticipant` row on a `PRIVATE` or `GROUP` room MUST be able to post a message there through `POST /rooms/:roomId/messages` with the same body-or-files rules as a `CHAT` room: trimmed `body` from 1 to 4000 characters or a non-empty `fileIds` array, no `title`, and optional `parentId` under the chat-quote rules. The API MUST sanitize supported markdown, validate any quote target, validate recognized mention tokens, claim any `fileIds` under the `message-attachments` capability, and create the message with the next room sequence in one transaction. For a `PRIVATE` room, that same transaction MUST clear `hiddenAt` for both room participants before it commits, whether or not either value is already null. It MUST NOT change either participant's `lastReadSequence`. For a `GROUP` room, message creation MUST NOT change participant hidden state. A caller without a participant row MUST receive `404` and `ROOM_NOT_FOUND`. An archived room MUST produce `409` and `ROOM_ARCHIVED`. Every failed request MUST leave the room sequence, messages, mentions, attachments, read cursors, and hidden states unchanged.

The mention parser, mention validation, mention index, notification behavior, stored mention tokens, and message rendering contract MUST remain the same for every room kind. This change only suppresses mention discovery and insertion in the panel's private-room composer.

#### Scenario: Participant posts in a private room
- **WHEN** one participant of a `PRIVATE` room submits body `selam`
- **THEN** the system persists the message with the next room sequence and both private participants have `hiddenAt` null

#### Scenario: Participant quotes in a private room
- **WHEN** one participant of a `PRIVATE` room submits a body and another message in that room as `parentId`
- **THEN** the system persists the message with that `parentId` and both private participants have `hiddenAt` null

#### Scenario: First message reveals the room to the peer
- **WHEN** the initiating participant posts the first message in a private room that is hidden for the peer
- **THEN** the message and the peer's cleared `hiddenAt` commit atomically while both read cursors stay unchanged

#### Scenario: Existing hidden state is restored for both participants
- **WHEN** either private participant posts while one or both private participant rows are hidden
- **THEN** both hidden states are cleared in the message transaction

#### Scenario: Group participant posts
- **WHEN** a group-room participant submits a valid body
- **THEN** the message is created with the next room sequence without changing any participant hidden state

#### Scenario: Non-participant cannot post
- **WHEN** a signed-in user who is not a participant posts to that private room
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`, creates no message, and changes no hidden state

#### Scenario: Archived project-room guard remains defensive
- **WHEN** a participant attempts to post to an archived project room through the shared message endpoint
- **THEN** the system responds with `409` and `ROOM_ARCHIVED`

#### Scenario: Failed private message keeps hidden state
- **WHEN** private-message creation fails because the body, quote, mention, permission, or transaction is invalid
- **THEN** no message or mention is created and neither participant's hidden or read state changes

#### Scenario: Private message mention support remains an API capability
- **WHEN** a valid client submits recognized mention tokens in a private-room message
- **THEN** the API validates, indexes, persists, and renders them under the existing mention contract

#### Scenario: File-only private message reveals the peer
- **WHEN** the initiating participant posts only a claimable file in a private room that is hidden for the peer
- **THEN** the message and the peer's cleared `hiddenAt` commit atomically

### Requirement: Message create validates mentions and persists MessageMention rows
Every successful message create path (chat, private, group, announcement root with a non-empty body, and announcement reply) MUST parse mention tokens from the stored `body`, reject invalid targets with `422` and `MENTION_INVALID` without persisting the message, and on success MUST persist the corresponding `MessageMention` rows in the same transaction as the message. An announcement root whose body is empty MUST NOT create mention rows. A chat, private, group, or announcement-reply message whose stored body is empty because it is file-only MUST NOT create mention rows. Mention token shape, participant and self rules, `@everyone` indexing, and notification fan-out MUST follow the `message-mentions` capability. Create responses and list items MUST continue to expose `body` as the stored markdown string including mention tokens; they MUST NOT be required to embed a separate mentions array.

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

#### Scenario: File-only chat has no mentions
- **WHEN** a project member posts a `CHAT` message with an empty body and one claimable file
- **THEN** the message is persisted and no `MessageMention` row is created for it

### Requirement: Authorized caller reads one message by id
A signed-in caller MUST be able to read one message by id. A successful response MUST be that message in the same shape as a list item (`id`, `roomId`, `parentId`, `title`, `body`, `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, `editedAt`, `replyTo`, `attachments`, author, mentions). The caller MUST be able to see the message's room under the same visibility rules as a room read. An unknown id MUST produce `404` and `MESSAGE_NOT_FOUND`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND` and MUST NOT receive the message body. A request without a valid session MUST be rejected with `401`. This read MUST NOT change stored rows.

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

#### Scenario: Read includes attachments
- **WHEN** a project member reads a message that has attachments
- **THEN** the response `attachments` matches the stored join rows

### Requirement: Author patches their own message
A signed-in caller MUST be able to patch a message they authored when they can currently see that message's room and that room's `archivedAt` is null. There MUST be no time limit after create. For a message in a `CHAT`, `PRIVATE`, or `GROUP` room, and for an announcement reply, the body MUST include a trimmed `body` of 1 to 4000 characters, or an empty trimmed `body` when that message already has at least one attachment, and MUST NOT include `title`, `parentId`, or `fileIds`. For an announcement root, the body MUST include a trimmed `title` of 1 to 120 characters and MAY include a trimmed `body` of at most 4000 characters; an omitted or blank body MUST be stored as an empty string. A successful patch whose trimmed `title` and `body` differ from the stored values MUST persist those fields, MUST set `editedAt` to the commit time, MUST return the message in the same shape as a list item including `editedAt` and `attachments`, and MUST leave `id`, `roomId`, `authorId`, `parentId`, `sequence`, `lastActivityAt`, `createdAt`, and attachments unchanged. A successful patch whose trimmed `title` and `body` equal the stored values MUST return the current message, MUST NOT change `editedAt` or any stored field, and MUST NOT emit a real-time event. A missing, blank (when the message has no attachments), or over-length field MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change the row. A caller who can see the room but did not author the message MUST receive `404` and `MESSAGE_NOT_FOUND` and MUST NOT change the row. An unknown id MUST produce `404` and `MESSAGE_NOT_FOUND`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A patch to a room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT change the row. A request without a valid session MUST be rejected with `401`. Mention validation and index rewrite on patch MUST follow the `message-mentions` capability.

#### Scenario: Author edits a chat body
- **WHEN** the author of a `CHAT` message submits a different trimmed body of 1 to 4000 characters
- **THEN** the stored body is the new text, `editedAt` is set, `sequence` is unchanged, and the response includes the new body and `editedAt`

#### Scenario: Author edits an announcement root title
- **WHEN** the author of an announcement root submits a different trimmed title and the same body
- **THEN** the stored title changes, `editedAt` is set, and `parentId` stays empty

#### Scenario: Identical patch is a no-op
- **WHEN** the author submits a body that trims to the stored body and, for a root, a title that trims to the stored title
- **THEN** the response is the current message, `editedAt` stays as it was, and no real-time event is emitted

#### Scenario: Other member cannot patch
- **WHEN** a signed-in member who can see the room patches a message they did not author
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and the stored body is unchanged

#### Scenario: Archived room rejects a patch
- **WHEN** the author patches their message in a room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and the stored body is unchanged

#### Scenario: Hidden room rejects a patch
- **WHEN** a signed-in user who cannot see a `PRIVATE` room patches a message they authored there
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and the stored body is unchanged

#### Scenario: Blank chat body is rejected
- **WHEN** the author submits a blank body for a `CHAT` message that has no attachments
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the stored body is unchanged

#### Scenario: File-only chat may keep an empty body
- **WHEN** the author of a `CHAT` message that has attachments submits a blank body
- **THEN** the stored body is empty, `editedAt` is set if the previous body was non-empty, and attachments are unchanged
