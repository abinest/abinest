# Spec Delta

## MODIFIED Requirements

### Requirement: Message payloads identify system messages
Every message in list, read, create, patch, and real-time payloads MUST include `kind` (`USER` or `SYSTEM`), `systemEvent` (a `MessageSystemEvent` value or null), and `subject` (the public user `id`, `email`, `name`, `avatarUpdatedAt` of `subjectUserId`, or null). A `USER` message MUST have `systemEvent` null and `subject` null. A chat-style room list MUST include system messages in sequence order with user messages. Every message MUST also include `call`: for a `CALL` message whose call still exists, an object with `id`, `outcome`, `callerId`, `answeredAt` and `endedAt`; otherwise null.

#### Scenario: User message fields
- **WHEN** a participant lists a group message they posted
- **THEN** the item has `kind` `USER`, `systemEvent` null, and `subject` null

#### Scenario: System message in the list
- **WHEN** a participant lists a group after Ada added Cem
- **THEN** the page includes an item with `kind` `SYSTEM`, `systemEvent` `PARTICIPANT_ADDED`, author Ada, and `subject` Cem

#### Scenario: Deleted subject
- **WHEN** the subject user of a `PARTICIPANT_REMOVED` message has been deleted
- **THEN** that item has `subject` null

#### Scenario: Call summary
- **WHEN** a participant lists a private room after a completed call
- **THEN** the page includes an item with `systemEvent` `CALL` and `call` holding outcome `COMPLETED`, `callerId`, `answeredAt` and `endedAt`

#### Scenario: Non-call messages have no call
- **WHEN** a participant lists a user message or a group lifecycle message
- **THEN** that item has `call` null
