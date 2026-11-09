# Spec Delta

## MODIFIED Requirements

### Requirement: Authorized caller lists messages in a room
A signed-in caller who can see a room MUST be able to list its messages as a cursor page (`data`, `nextCursor`, `hasMore`). For kind `ANNOUNCEMENT` the page MUST include only messages whose `parentId` is empty (roots), and the default order when no sort is given MUST be `lastActivityAt` descending. For kind `CHAT`, `PRIVATE`, and `GROUP` the page MUST include every message in that room, including messages whose `parentId` is set, and the default order when no sort is given MUST be `createdAt` descending. Each item MUST include id, room id, `parentId`, `title`, `body`, room-local `sequence`, `lastActivityAt`, `createdAt`, `updatedAt`, `editedAt`, `replyTo`, `attachments`, `pluginId`, `pluginRef`, and the author's public user (`id`, `email`, `name`, `avatarUpdatedAt`). `pluginId` and `pluginRef` MUST both be null for a host markdown message and MUST both be non-null for a plugin message. `editedAt` MUST be the last content-edit time, or null when the message has never been content-edited. `avatarUpdatedAt` MUST be an ISO datetime string when that author has an avatar, or null when they do not. The author object MUST NOT include avatar URLs or storage keys. `attachments` MUST follow the `message-attachments` capability. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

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

#### Scenario: Ordinary item has null plugin pointer
- **WHEN** a project member lists a chat message posted as markdown
- **THEN** that item's `pluginId` and `pluginRef` are null

#### Scenario: Poll item carries plugin pointer
- **WHEN** a project member lists a chat message created as a poll
- **THEN** that item's `pluginId` is `poll` and `pluginRef` is the poll id
