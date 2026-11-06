# Spec Delta

## MODIFIED Requirements

### Requirement: Active room receives idempotent message-created events
After a message transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.created` event containing the created message, its room id, its room sequence, its root thread id when it is an announcement reply, and the root's resulting last activity time. When the created message is a `CHAT`, `PRIVATE`, or `GROUP` message, including one whose `parentId` is set, `threadId` MUST be null and `threadLastActivityAt` MUST be null. The created message in the event MUST include `replyTo` and `attachments` in the same shape as a list item. The event MUST contain a stable message id so clients can ignore a duplicate HTTP response or repeated event. The system MUST NOT emit the event for a transaction that rolls back.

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

#### Scenario: Attachments ride on the created event
- **WHEN** user B commits a message with one attached PNG while user A is subscribed
- **THEN** user A's `message.created` payload includes that file in `message.attachments` and omits `storageKey`

### Requirement: Active room receives idempotent message-updated events
After a content-changing message patch transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.updated` event containing the updated message and its room id. The event MUST contain the same stable message id as create so clients replace the existing row in place and MUST NOT append a second copy. The event MUST include `editedAt`, the new `title` and `body`, and the stored `attachments`. The event MUST NOT include a new sequence, MUST NOT include a new `lastActivityAt` for an announcement root, MUST NOT change attachments, and MUST NOT be accompanied by `room.unread.updated` for that patch. The system MUST NOT emit `message.updated` for a transaction that rolls back or for a no-op identical patch. Events received more than once MUST remain idempotent by message id.

#### Scenario: Another caller sees the edit
- **WHEN** user B commits a content patch while user A has an authorized subscription to that room
- **THEN** user A receives a `message.updated` event sufficient to replace that message in place without fetching it again

#### Scenario: Sender sees one copy
- **WHEN** the sender has already applied the HTTP patch response and later receives the event with the same message id
- **THEN** the panel keeps one copy of that message with the patched body

#### Scenario: Failed or identical patch emits nothing
- **WHEN** a patch is rejected, rolls back, or does not change title or body
- **THEN** no `message.updated` event is delivered

#### Scenario: Edit does not increment unread
- **WHEN** a content patch commits in a room another caller is not viewing
- **THEN** that caller does not receive `room.unread.updated` because of that patch

#### Scenario: Edit keeps attachments
- **WHEN** user B patches the body of a message that has attachments
- **THEN** user A's `message.updated` payload has the same `attachments` as before the patch
