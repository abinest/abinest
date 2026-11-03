# Spec Delta

## ADDED Requirements

### Requirement: A parent patch refreshes quote previews in cache
When a `message.updated` event replaces a visible message, the panel MUST also update `replyTo` on every already-loaded message in that room whose `parentId` equals the updated message id so the quote preview matches the new stored body and author. The panel MUST NOT append a second copy of the quoting message. The server MUST NOT emit a second event for those quoting messages. Missed parent patches MUST remain recoverable through message HTTP reads of the open room, which return live `replyTo`.

#### Scenario: Quote preview follows the parent edit
- **WHEN** user A has a quoting chat message on screen and user B patches that parent body
- **THEN** user A sees the quoting row's quote preview update to the new first line without a second copy of the quoting message

#### Scenario: Unrelated rows stay
- **WHEN** a `message.updated` event arrives for a message that no loaded row quotes
- **THEN** other rows' `replyTo` values stay unchanged

## MODIFIED Requirements

### Requirement: Active room receives idempotent message-created events
After a message transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.created` event containing the created message, its room id, its room sequence, its root thread id when it is an announcement reply, and the root's resulting last activity time. When the created message is a `CHAT`, `PRIVATE`, or `GROUP` message, including one whose `parentId` is set, `threadId` MUST be null and `threadLastActivityAt` MUST be null. The created message in the event MUST include `replyTo` in the same shape as a list item. The event MUST contain a stable message id so clients can ignore a duplicate HTTP response or repeated event. The system MUST NOT emit the event for a transaction that rolls back.

#### Scenario: Another caller posts in the active room
- **WHEN** user B commits a message while user A has an authorized subscription to that room
- **THEN** user A receives a `message.created` event sufficient to append the message without fetching it again

#### Scenario: A chat quote is not a thread reply
- **WHEN** user B commits a `CHAT` message whose `parentId` is another message in that room
- **THEN** user A receives `message.created` with `threadId` null, `threadLastActivityAt` null, and `message.replyTo.id` equal to that parent

#### Scenario: Sender sees one copy
- **WHEN** the sender has already inserted the HTTP create response and later receives the event with the same message id
- **THEN** the panel keeps one copy of that message

#### Scenario: Failed write emits nothing
- **WHEN** message creation is rejected or its transaction rolls back
- **THEN** no `message.created` event is delivered
