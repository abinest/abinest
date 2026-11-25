# Spec Delta

## ADDED Requirements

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
