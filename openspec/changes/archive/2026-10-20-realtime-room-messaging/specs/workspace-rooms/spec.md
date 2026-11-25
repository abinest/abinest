# Spec Delta

## MODIFIED Requirements

### Requirement: Signed-in caller reads the directory
A signed-in caller MUST be able to read one directory that contains every project they have a membership on, each project's workspaces and those workspaces' rooms, and every `PRIVATE` or `GROUP` room where they have a `RoomParticipant` row. Each project item MUST include id, name, slug, the caller's membership role, and nested workspaces. Each workspace item MUST include id, name, slug, and nested rooms. Each workspace room MUST include id, name, slug, and kind `ANNOUNCEMENT` or `CHAT`. Each private or group room MUST include id, kind, `hiddenAt`, `lastReadAt`, and participants as public user fields (`id`, `email`, `name`). Every room item MUST include the caller's non-negative `unreadCount` and `lastReadSequence`. A group room MUST also include name and slug. A private room MUST NOT use `Room.name` as the display name; the other participant's public user MUST be present. Projects the caller does not belong to MUST NOT appear. A `PRIVATE` or `GROUP` room the caller does not participate in MUST NOT appear. Directory responses for `ANNOUNCEMENT` and `CHAT` rooms MUST NOT expose a participant list even though those rooms MAY store `RoomParticipant` rows for the read cursor. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member sees nested project rooms
- **WHEN** a signed-in member of project `XXX` has workspace `Genel` with rooms `Duyurular` (`ANNOUNCEMENT`) and `Genel Chat` (`CHAT`)
- **THEN** the directory includes that project, workspace, both rooms, and the caller's unread count and read sequence for each room

#### Scenario: Foreign project is absent
- **WHEN** a signed-in user lists the directory and another project exists they have not joined
- **THEN** that project and every room unread count under it are absent

#### Scenario: Private room shows the other user
- **WHEN** a signed-in user participates in a `PRIVATE` room with one other user
- **THEN** that room appears with kind `PRIVATE`, the other participant's public user instead of the stored room name, and the caller's unread state

#### Scenario: Non-participant private room is absent
- **WHEN** two other users share a `PRIVATE` room
- **THEN** that room and its unread count are absent from the caller's directory

#### Scenario: Missing session
- **WHEN** a directory request has no valid session
- **THEN** the system responds with `401`

### Requirement: Participant marks a private or group room read or hidden
A caller who can currently see an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room MUST be able to mark that room read through a supplied message sequence. The write MUST change only that caller's `RoomParticipant.lastReadSequence` and MUST advance monotonically. Omitting the sequence MUST mark through the room's latest committed sequence for compatibility. A supplied sequence greater than the room's latest committed sequence MUST be rejected with `422` and `VALIDATION_FAILED`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A caller who participates in a `PRIVATE` or `GROUP` room MUST additionally be able to set or clear only their own `hiddenAt`; a workspace `ANNOUNCEMENT` or `CHAT` room MUST continue to reject hide writes with `409` and `ROOM_KIND_INVALID`. Hidden rooms MUST still appear in the directory response with `hiddenAt` set.

#### Scenario: Workspace room is marked through a message
- **WHEN** a project member marks a visible chat room read through sequence 12
- **THEN** only that member's `RoomParticipant.lastReadSequence` advances to at least 12 and the resulting unread count excludes messages through 12

#### Scenario: Mark read
- **WHEN** a participant marks a private room read
- **THEN** that participant's read state changes and the other participant's read state is unchanged

#### Scenario: Older read write cannot move backwards
- **WHEN** the caller has read through sequence 12 and later marks through sequence 9
- **THEN** the stored read sequence remains 12

#### Scenario: Future sequence is rejected
- **WHEN** a caller marks through sequence 20 while the room's latest committed sequence is 15
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not change the read state

#### Scenario: Hide does not delete
- **WHEN** a participant hides a group room
- **THEN** the directory still includes that room with `hiddenAt` set for the caller, and the other participants still see it

#### Scenario: Workspace room cannot hide
- **WHEN** a project member hides an `ANNOUNCEMENT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

## ADDED Requirements

### Requirement: RoomParticipant stores the read cursor
The Prisma `RoomParticipant` model MUST include a required `lastReadSequence` integer field with default `0`. The existing `(roomId, userId)` uniqueness, `userId` index, `role` default `MEMBER`, nullable `lastReadAt`, nullable `hiddenAt`, and cascade deletes on `room` and `user` MUST remain. The schema MUST NOT include a separate `RoomReadState` model or `room_read_states` table; the read cursor MUST live only on `RoomParticipant`. The schema MUST NOT include a `RealtimeOutbox` model. Read-cursor participant rows for workspace rooms MUST use the same model and cascade rules as private/group participants.

#### Scenario: Schema places the cursor on participants
- **WHEN** the Prisma schema for this change is generated
- **THEN** `RoomParticipant.lastReadSequence` defaults to `0` and no `RoomReadState` model exists

#### Scenario: Deleting a room removes cursor rows
- **WHEN** a room is deleted
- **THEN** its participant rows including `lastReadSequence` are cascade-deleted

### Requirement: Unread count is derived from RoomParticipant read sequence
For every room visible to a caller, `unreadCount` MUST equal the number of committed messages in that room whose sequence is greater than the caller's `RoomParticipant.lastReadSequence` and whose author is not the caller. Announcement roots and replies MUST both contribute one message each. The count MUST be durable across logout, reconnect, browser restart, and multiple devices. A real-time value and a later directory read MUST converge to the same count.

#### Scenario: Root and reply both count
- **WHEN** another user creates one announcement root and one reply after the caller's read sequence
- **THEN** that room's unread count increases by two

#### Scenario: Own message is excluded
- **WHEN** the caller creates a message after their read sequence
- **THEN** that message does not add to the caller's unread count

#### Scenario: Restart preserves unread
- **WHEN** a caller has three unread messages and signs in from a new browser session
- **THEN** the directory reports three unread messages without relying on prior client memory

### Requirement: Workspace rooms store a read-cursor participant for each project member
When a project membership is created, the system MUST create a `RoomParticipant` row for that user on every existing workspace `ANNOUNCEMENT` and `CHAT` room of that project, with `lastReadSequence` equal to each room's latest committed sequence. When a workspace `ANNOUNCEMENT` or `CHAT` room is created, the system MUST create a `RoomParticipant` row for every current project member with `lastReadSequence` zero. Those rows MUST exist only to hold the read cursor; they MUST NOT grant hide behavior, MUST NOT appear in the directory participant list, and MUST NOT replace project membership as the visibility rule for workspace rooms. Private and group rooms KEEP their existing participant lifecycle; new private/group participants MUST start at the room's then-current latest sequence.

#### Scenario: New project member has no historical badge
- **WHEN** a user joins a project whose chat room already has 50 messages
- **THEN** the user can read those messages, has a participant row for that room, and initially has unread count zero for that room

#### Scenario: Later message becomes unread
- **WHEN** another user posts after the new member's read sequence was initialized
- **THEN** that later message increases the new member's unread count

#### Scenario: New workspace room starts members at zero
- **WHEN** a project admin creates a chat room on a workspace with three members
- **THEN** each member has a participant row with `lastReadSequence` zero and unread count zero

### Requirement: Participant cursor schema is applied without backfill
The `RoomParticipant.lastReadSequence` column and the removal of any separate read-state table MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill historical unread state from timestamps or prior tables. Local and development environments MUST apply the schema by hard-resetting the database.

#### Scenario: Cursor column arrives via create-only migration
- **WHEN** the schema migration for participant cursors is produced
- **THEN** it is generated by the create-only script and is not hand-edited

#### Scenario: Hard reset replaces backfill
- **WHEN** this change is applied locally
- **THEN** the database is hard-reset and no unread-state backfill runs
