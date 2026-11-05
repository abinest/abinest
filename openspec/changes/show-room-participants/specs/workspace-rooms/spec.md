# Spec Delta

## ADDED Requirements

### Requirement: Room read returns the visible roster
A caller who can currently see a room MUST receive that room's roster on a successful `GET /rooms/:id`. Each roster item MUST include `userId`, `email`, `name`, `avatarUpdatedAt`, and `role`. `avatarUpdatedAt` MUST be an ISO timestamp when that user has an avatar and MUST be null otherwise. The HTTP body MUST NOT include public status or stored availability. The list MUST be ordered by name ascending with null names last, then email ascending, then `userId` ascending. The caller MUST be included when they belong on that roster. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

For a `GROUP` or `PRIVATE` room the roster MUST be every `RoomParticipant` row on that room. `role` MUST be that row's `OWNER` or `MEMBER`.

For an `ANNOUNCEMENT` room the roster MUST be every current project `Membership` on that room's project. `role` MUST be null. The roster MUST NOT be built from `RoomParticipant` read-cursor rows. A user whose membership has been removed MUST be absent even if a cursor row remains. A project `MEMBER` MUST receive this roster; the read MUST NOT require project admin. `GET /projects/:slug/members` MUST stay limited to membership admins.

For a `CHAT` room `participants` MUST be an empty array.

This change MUST NOT add or alter a Prisma model, field, enum, relation, index, uniqueness constraint, nullability, default, or cascade, and MUST NOT create a migration or backfill.

#### Scenario: Group roster includes roles and avatars
- **WHEN** a group owner reads a `GROUP` room that has an owner with an avatar and two members without avatars
- **THEN** the response `participants` list contains those three people, each with `avatarUpdatedAt` set or null, and the owner's `role` is `OWNER`

#### Scenario: Thread roster is current project members
- **WHEN** a project `MEMBER` reads an `ANNOUNCEMENT` room whose project has Ada and Bob as members
- **THEN** `participants` contains Ada and Bob with `role` null and does not require project admin

#### Scenario: Removed member is absent from the thread roster
- **WHEN** Carol's project membership is deleted and a leftover `RoomParticipant` cursor row remains on that announcement room
- **THEN** a later room read does not include Carol in `participants`

#### Scenario: Chat roster stays empty
- **WHEN** a project member reads a `CHAT` room
- **THEN** `participants` is an empty array

#### Scenario: Directory still omits workspace participants
- **WHEN** the same caller reads `GET /directory`
- **THEN** each `ANNOUNCEMENT` and `CHAT` room item has no participant list

#### Scenario: Database schema stays unchanged
- **WHEN** this change is applied
- **THEN** no Prisma schema change, migration, or data backfill is produced

## MODIFIED Requirements

### Requirement: Workspace rooms store a read-cursor participant for each project member
When a project membership is created, the system MUST create a `RoomParticipant` row for that user on every existing workspace `ANNOUNCEMENT` and `CHAT` room of that project, with `lastReadSequence` equal to each room's latest committed sequence. When a workspace `ANNOUNCEMENT` or `CHAT` room is created, the system MUST create a `RoomParticipant` row for every current project member with `lastReadSequence` zero. Those rows MUST exist only to hold the read cursor; they MUST NOT grant hide behavior, MUST NOT appear in the directory participant list, MUST NOT be the source of an `ANNOUNCEMENT` room GET roster, and MUST NOT replace project membership as the visibility rule for workspace rooms. Private and group rooms KEEP their existing participant lifecycle; new private/group participants MUST start at the room's then-current latest sequence.

#### Scenario: New project member has no historical badge
- **WHEN** a user joins a project whose chat room already has 50 messages
- **THEN** the user can read those messages, has a participant row for that room, and initially has unread count zero for that room

#### Scenario: Later message becomes unread
- **WHEN** another user posts after the new member's read sequence was initialized
- **THEN** that later message increases the new member's unread count

#### Scenario: New workspace room starts members at zero
- **WHEN** a project admin creates a chat room on a workspace with three members
- **THEN** each member has a participant row with `lastReadSequence` zero and unread count zero

#### Scenario: Announcement GET does not list leftover cursors
- **WHEN** a former project member still has a cursor row on an announcement room
- **THEN** that user is absent from that room's GET `participants` list
