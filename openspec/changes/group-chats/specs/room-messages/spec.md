## MODIFIED Requirements

### Requirement: Private or group participant posts a chat message
A caller who has a `RoomParticipant` row on a `PRIVATE` room, or is an active participant of a `GROUP` room, MUST be able to post a message there through `POST /rooms/:roomId/messages` with the same body-or-files rules as a `CHAT` room: trimmed `body` from 1 to 4000 characters or a non-empty `fileIds` array, no `title`, and optional `parentId` under the chat-quote rules. The API MUST sanitize supported markdown, validate any quote target, validate recognized mention tokens, claim any `fileIds` under the `message-attachments` capability, and create the message with the next room sequence in one transaction. For a `PRIVATE` room, that same transaction MUST clear `hiddenAt` for both room participants before it commits, whether or not either value is already null. It MUST NOT change either participant's `lastReadSequence`. For a `GROUP` room, message creation MUST NOT change participant hidden state. A caller without a participant row MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant MUST receive `409` and `ROOM_LEFT`. An archived room MUST produce `409` and `ROOM_ARCHIVED`. Every failed request MUST leave the room sequence, messages, mentions, attachments, read cursors, and hidden states unchanged.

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

#### Scenario: Former group participant cannot post
- **WHEN** a former participant posts to the group
- **THEN** the system responds with `409` and `ROOM_LEFT` and creates no message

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

### Requirement: Author patches their own message
A signed-in caller MUST be able to patch a message they authored when they can currently see that message's room, they are not a former participant of it, and that room's `archivedAt` is null. There MUST be no time limit after create. For a message in a `CHAT`, `PRIVATE`, or `GROUP` room, and for an announcement reply, the body MUST include a trimmed `body` of 1 to 4000 characters, or an empty trimmed `body` when that message already has at least one attachment, and MUST NOT include `title`, `parentId`, or `fileIds`. For an announcement root, the body MUST include a trimmed `title` of 1 to 120 characters and MAY include a trimmed `body` of at most 4000 characters; an omitted or blank body MUST be stored as an empty string. A successful patch whose trimmed `title` and `body` differ from the stored values MUST persist those fields, MUST set `editedAt` to the commit time, MUST return the message in the same shape as a list item including `editedAt` and `attachments`, and MUST leave `id`, `roomId`, `authorId`, `parentId`, `sequence`, `lastActivityAt`, `createdAt`, and attachments unchanged. A successful patch whose trimmed `title` and `body` equal the stored values MUST return the current message, MUST NOT change `editedAt` or any stored field, and MUST NOT emit a real-time event. A missing, blank (when the message has no attachments), or over-length field MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT change the row. A caller who can see the room but did not author the message MUST receive `404` and `MESSAGE_NOT_FOUND` and MUST NOT change the row. An unknown id MUST produce `404` and `MESSAGE_NOT_FOUND`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A former group participant MUST receive `409` and `ROOM_LEFT` and MUST NOT change the row. A patch to a room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT change the row. A request without a valid session MUST be rejected with `401`. Mention validation and index rewrite on patch MUST follow the `message-mentions` capability.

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

#### Scenario: Former group participant cannot patch
- **WHEN** a former participant patches a message they posted before leaving
- **THEN** the system responds with `409` and `ROOM_LEFT` and the stored body is unchanged

#### Scenario: Blank chat body is rejected
- **WHEN** the author submits a blank body for a `CHAT` message that has no attachments
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the stored body is unchanged

#### Scenario: File-only chat may keep an empty body
- **WHEN** the author of a `CHAT` message that has attachments submits a blank body
- **THEN** the stored body is empty, `editedAt` is set if the previous body was non-empty, and attachments are unchanged

## ADDED Requirements

### Requirement: Message payloads identify system messages
Every message in list, read, create, patch, and real-time payloads MUST include `kind` (`USER` or `SYSTEM`), `systemEvent` (a `MessageSystemEvent` value or null), and `subject` (the public user `id`, `email`, `name`, `avatarUpdatedAt` of `subjectUserId`, or null). A `USER` message MUST have `systemEvent` null and `subject` null. A chat-style room list MUST include system messages in sequence order with user messages.

#### Scenario: User message fields
- **WHEN** a participant lists a group message they posted
- **THEN** the item has `kind` `USER`, `systemEvent` null, and `subject` null

#### Scenario: System message in the list
- **WHEN** a participant lists a group after Ada added Cem
- **THEN** the page includes an item with `kind` `SYSTEM`, `systemEvent` `PARTICIPANT_ADDED`, author Ada, and `subject` Cem

#### Scenario: Deleted subject
- **WHEN** the subject user of a `PARTICIPANT_REMOVED` message has been deleted
- **THEN** that item has `subject` null

### Requirement: System messages cannot be patched
A content patch of a `SYSTEM` message MUST be rejected with `404` and `MESSAGE_NOT_FOUND`, including when the caller is its author, and MUST NOT change the row or emit an event.

#### Scenario: Author patches a system message
- **WHEN** Ada patches the `GROUP_CREATED` message Ada authored
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and the row is unchanged
