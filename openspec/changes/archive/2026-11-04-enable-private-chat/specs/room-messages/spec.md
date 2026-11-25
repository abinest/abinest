# room-messages Spec Delta

## MODIFIED Requirements

### Requirement: Private or group participant posts a chat message
A caller who has a `RoomParticipant` row on a `PRIVATE` or `GROUP` room MUST be able to post a message there through `POST /rooms/:roomId/messages` with the same body rules as a `CHAT` room: trimmed `body` from 1 to 4000 characters, no `title`, and optional `parentId` under the chat-quote rules. The API MUST sanitize supported markdown, validate any quote target, validate recognized mention tokens, and create the message with the next room sequence in one transaction. For a `PRIVATE` room, that same transaction MUST clear `hiddenAt` for both room participants before it commits, whether or not either value is already null. It MUST NOT change either participant's `lastReadSequence`. For a `GROUP` room, message creation MUST NOT change participant hidden state. A caller without a participant row MUST receive `404` and `ROOM_NOT_FOUND`. An archived room MUST produce `409` and `ROOM_ARCHIVED`. Every failed request MUST leave the room sequence, messages, mentions, read cursors, and hidden states unchanged.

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
