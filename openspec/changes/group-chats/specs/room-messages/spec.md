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
