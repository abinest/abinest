# Spec Delta

## MODIFIED Requirements

### Requirement: Project member posts a chat message
A caller who has a membership on the project MUST be able to post a message in a `CHAT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and MUST NOT include `title` or `parentId`. A successful post MUST persist `parentId` empty and `title` empty, MUST return the message including the author, and MUST leave other rooms unchanged. A missing, blank, or over-length `body` MUST be rejected with `422` and `VALIDATION_FAILED`. A post to a `CHAT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member posts in Dev Chat
- **WHEN** a project member submits body `merhaba` to a `CHAT` room
- **THEN** the system persists one message with empty `title` and empty `parentId` and returns it

#### Scenario: Title is rejected on chat
- **WHEN** a project member includes `title` when posting to a `CHAT` room
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not persist a message

#### Scenario: Archived chat rejects a post
- **WHEN** a project member submits body `merhaba` to a `CHAT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Project member posts an announcement root
A caller who has a membership on the project MUST be able to post a root in an `ANNOUNCEMENT` room on that project when that room's `archivedAt` is null. The body MUST include a trimmed `title` of 1 to 120 characters and MAY include a trimmed `body` of at most 4000 characters. An omitted or blank `body` MUST be stored as an empty string. `parentId` MUST NOT be present. A successful post MUST persist `parentId` empty and MUST return the root. A missing or blank title MUST be rejected with `422` and `VALIDATION_FAILED`. A post to an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`. A caller with no membership MUST receive `404` and `ROOM_NOT_FOUND`.

#### Scenario: Member posts a lunch announcement
- **WHEN** a project member submits title `Ogle yemegi` and a body to an `ANNOUNCEMENT` room
- **THEN** the system persists a root with that title and body and empty `parentId`

#### Scenario: Title-only root
- **WHEN** a project member submits only a title
- **THEN** the stored `body` is an empty string and `parentId` is empty

#### Scenario: Chat room rejects a title
- **WHEN** a project member posts a title without using an `ANNOUNCEMENT` room
- **THEN** the system does not persist an announcement root

#### Scenario: Archived thread room rejects a root
- **WHEN** a project member submits a title to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message

### Requirement: Project member replies to an announcement
A caller who has a membership on the project MUST be able to reply to a root in the same `ANNOUNCEMENT` room when that room's `archivedAt` is null. The body MUST include a trimmed `body` of 1 to 4000 characters and a `parentId` that is that root's id. `title` MUST NOT be present. A successful reply MUST persist empty `title` and MUST return the reply. A `parentId` that is a reply, a root in another room, or unknown MUST produce `404` and `MESSAGE_NOT_FOUND` and MUST NOT persist a message. Posting a `parentId` to a `CHAT`, `PRIVATE`, or `GROUP` room MUST produce `409` and `ROOM_KIND_INVALID`. A reply in an `ANNOUNCEMENT` room whose `archivedAt` is set MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST NOT persist a message or clear `archivedAt`.

#### Scenario: Member replies to a root
- **WHEN** a project member submits body `ben de gelirim` and the root id as `parentId`
- **THEN** the system persists a reply under that root

#### Scenario: Reply to a reply is rejected
- **WHEN** a project member uses another reply's id as `parentId`
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND` and does not persist a message

#### Scenario: Parent on a chat room is rejected
- **WHEN** a project member includes `parentId` when posting to a `CHAT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and does not persist a message

#### Scenario: Archived thread room rejects a reply
- **WHEN** a project member submits a body and a root id to an `ANNOUNCEMENT` room whose `archivedAt` is set
- **THEN** the system responds with `409` and `ROOM_ARCHIVED` and does not persist a message
