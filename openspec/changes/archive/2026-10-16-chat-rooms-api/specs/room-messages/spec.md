# Spec Delta

## Purpose

Defines how a signed-in user writes an announcement root, an announcement reply or a plain chat message in a room they are authorized for, and reads them as a cursor-paged list.

## ADDED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). Default order MUST be `createdAt` descending when no sort is given. For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots). For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room; those kinds MUST NOT persist a non-empty `parentId`. Each item MUST include id, room id, `parentId`, `title`, `body`, `createdAt`, `updatedAt`, and the author's public user (`id`, `email`, `name`). A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Chat page is a flat stream
- **WHEN** a project member lists messages in a `CHAT` room that has three messages
- **THEN** the page contains those three messages, newest `createdAt` first, each with empty `parentId` and empty `title`

#### Scenario: Announcement page is roots only
- **WHEN** a project member lists messages in an `ANNOUNCEMENT` room that has two roots and three replies
- **THEN** the page contains the two roots and does not contain the replies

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
A caller who has a membership on the project MUST be able to post a message in a `CHAT` room on that project. The body MUST include a trimmed `body` of 1 to 4000 characters and MUST NOT include `title` or `parentId`. A successful post MUST persist `parentId` empty and `title` empty, MUST return the message including the author, and MUST leave other rooms unchanged. A missing, blank, or over-length `body` MUST be rejected with `422` and `VALIDATION_FAILED`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member posts in Dev Chat
- **WHEN** a project member submits body `merhaba` to a `CHAT` room
- **THEN** the system persists one message with empty `title` and empty `parentId` and returns it

#### Scenario: Title is rejected on chat
- **WHEN** a project member includes `title` when posting to a `CHAT` room
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not persist a message

### Requirement: Project member posts an announcement root
A caller who has a membership on the project MUST be able to post a root in an `ANNOUNCEMENT` room on that project. The body MUST include a trimmed `title` of 1 to 120 characters and MAY include a trimmed `body` of at most 4000 characters. An omitted or blank `body` MUST be stored as an empty string. `parentId` MUST NOT be present. A successful post MUST persist `parentId` empty and MUST return the root. A missing or blank title MUST be rejected with `422` and `VALIDATION_FAILED`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`.

#### Scenario: Member posts a lunch announcement
- **WHEN** a project member submits title `Ogle yemegi` and a body to an `ANNOUNCEMENT` room
- **THEN** the system persists a root with that title and body and empty `parentId`

#### Scenario: Title-only root
- **WHEN** a project member submits only a title
- **THEN** the stored `body` is an empty string and `parentId` is empty

#### Scenario: Chat room rejects a title
- **WHEN** a project member posts a title without using an `ANNOUNCEMENT` room
- **THEN** the system does not persist an announcement root

### Requirement: Project member replies to an announcement
A caller who has a membership on the project MUST be able to reply to a root in the same `ANNOUNCEMENT` room. The body MUST include a trimmed `body` of 1 to 4000 characters and a `parentId` that is that root's id. `title` MUST NOT be present. A successful reply MUST persist empty `title` and MUST return the reply. A `parentId` that is a reply, a root in another room, or unknown MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. Posting a `parentId` to a `CHAT`, `PRIVATE`, or `GROUP` room MUST produce `409` and `ROOM_KIND_INVALID`.

#### Scenario: Member replies to a root
- **WHEN** a project member submits body `ben de gelirim` and the root id as `parentId`
- **THEN** the system persists a reply under that root

#### Scenario: Reply to a reply is rejected
- **WHEN** a project member uses another reply's id as `parentId`
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Parent on a chat room is rejected
- **WHEN** a project member includes `parentId` when posting to a `CHAT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and does not persist a message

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
