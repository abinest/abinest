# Spec Delta

## ADDED Requirements

### Requirement: Caller mutes a visible room
A caller who can currently see an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room MUST be able to set or clear only their own `RoomParticipant.mutedAt` through `PATCH /rooms/:id/mute` with body `{ muted }` where `muted` is a boolean. `muted` true MUST set `mutedAt` to the current time when it was empty and MUST keep the original timestamp when it was already set. `muted` false MUST set `mutedAt` to null. The write MUST NOT change `hiddenAt`, `lastReadSequence`, `lastReadAt`, or any other participant's row. A successful write MUST return the caller-visible room including `mutedAt`. A workspace `ANNOUNCEMENT` or `CHAT` room MUST accept mute. Creating a message, including a private message that clears `hiddenAt`, MUST NOT change `mutedAt`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A body that omits `muted` or includes another field MUST be rejected with `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`. Hide writes MUST remain on `PATCH /rooms/:id/hidden` and MUST continue to reject workspace rooms with `409` and `ROOM_KIND_INVALID`.

#### Scenario: Mute a workspace chat
- **WHEN** a project member sends `{ "muted": true }` for a visible chat room
- **THEN** that member's `mutedAt` is set, other members' mute state is unchanged, and the room remains in the directory

#### Scenario: Unmute
- **WHEN** that member later sends `{ "muted": false }`
- **THEN** that member's `mutedAt` is null

#### Scenario: Private message keeps mute
- **WHEN** a muted private-room participant posts a message
- **THEN** both participants' `hiddenAt` follow the existing private-message rule and the caller's `mutedAt` stays set

#### Scenario: Hide stays invalid on announcement
- **WHEN** a project member hides an `ANNOUNCEMENT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and `mutedAt` is unchanged

#### Scenario: Unknown room
- **WHEN** a signed-in caller mutes a room they cannot see
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

### Requirement: Room GET includes the caller's mutedAt
A successful `GET /rooms/:id` for a visible `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room MUST include the caller's `mutedAt` as an ISO timestamp or null. Workspace rooms MUST include `mutedAt` even though they reject hide writes. `hiddenAt` on that payload MUST remain null for workspace rooms and MUST remain the caller's hide timestamp for `PRIVATE` and `GROUP` rooms. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`.

#### Scenario: Muted chat GET
- **WHEN** a project member whose `mutedAt` is set reads that chat room by id
- **THEN** the body includes a non-null `mutedAt`

#### Scenario: Unmuted announcement GET
- **WHEN** a project member whose `mutedAt` is null reads an announcement room
- **THEN** the body includes `mutedAt` null and `hiddenAt` null

### Requirement: RoomParticipant mute column is applied without backfill
The Prisma `RoomParticipant` model MUST gain a nullable `mutedAt` field of type `DateTime` with no default. A null value MUST mean the room is not muted for that participant. A non-null value MUST mean that participant has muted sound for that room. Existing `RoomParticipant` fields, the `(roomId, userId)` uniqueness, the `userId` index, `role` default `MEMBER`, nullable `lastReadAt`, nullable `hiddenAt`, required `lastReadSequence` default `0`, and cascade deletes on `room` and `user` MUST remain. The schema MUST NOT add a boolean mute column, a mute table, or mute keys in `user_preferences`. The column MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill `mutedAt`; existing rows MUST remain null. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical mute state.

#### Scenario: New column shape
- **WHEN** the schema is applied
- **THEN** `room_participants` has nullable `mutedAt` and still has `hiddenAt` and `lastReadSequence`

#### Scenario: Existing participants stay unmuted
- **WHEN** the schema is applied on a database that already has participant rows
- **THEN** those rows have `mutedAt` null

## MODIFIED Requirements

### Requirement: Signed-in caller reads the directory
A signed-in caller MUST be able to read one directory that contains every project they have a membership on, each project's workspaces and those workspaces' rooms, and every `PRIVATE` or `GROUP` room where they have a `RoomParticipant` row. Each project item MUST include id, name, slug, the caller's membership role, and nested workspaces. Each workspace item MUST include id, name, slug, and nested rooms. Each workspace room MUST include id, name, slug, and kind `ANNOUNCEMENT` or `CHAT`. Each private or group room MUST include id, kind, `hiddenAt`, `lastReadAt`, and participants as public user fields (`id`, `email`, `name`). Every room item MUST include the caller's non-negative `unreadCount`, `lastReadSequence`, and `mutedAt` as an ISO timestamp or null. A group room MUST also include name and slug. A private room MUST NOT use `Room.name` as the display name; the other participant's public user MUST be present. Projects the caller does not belong to MUST NOT appear. A `PRIVATE` or `GROUP` room the caller does not participate in MUST NOT appear. Directory responses for `ANNOUNCEMENT` and `CHAT` rooms MUST NOT expose a participant list even though those rooms MAY store `RoomParticipant` rows for the read cursor. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member sees nested project rooms
- **WHEN** a signed-in member of project `XXX` has workspace `Genel` with rooms `Duyurular` (`ANNOUNCEMENT`) and `Genel Chat` (`CHAT`)
- **THEN** the directory includes that project, workspace, both rooms, and the caller's unread count, read sequence, and `mutedAt` for each room

#### Scenario: Foreign project is absent
- **WHEN** a signed-in user lists the directory and another project exists they have not joined
- **THEN** that project and every room unread count under it are absent

#### Scenario: Private room shows the other user
- **WHEN** a signed-in user participates in a `PRIVATE` room with one other user
- **THEN** that room appears with kind `PRIVATE`, the other participant's public user instead of the stored room name, and the caller's unread state

#### Scenario: Non-participant private room is absent
- **WHEN** two other users share a `PRIVATE` room
- **THEN** that room and its unread count are absent from the caller's directory

#### Scenario: Muted room still listed
- **WHEN** the caller has `mutedAt` set on a group room
- **THEN** that room remains in the directory with a non-null `mutedAt` and its unread count

#### Scenario: Missing session
- **WHEN** a directory request has no valid session
- **THEN** the system responds with `401`

### Requirement: RoomParticipant stores the read cursor
The Prisma `RoomParticipant` model MUST include a required `lastReadSequence` integer field with default `0`. The existing `(roomId, userId)` uniqueness, `userId` index, `role` default `MEMBER`, nullable `lastReadAt`, nullable `hiddenAt`, nullable `mutedAt`, and cascade deletes on `room` and `user` MUST remain. The schema MUST NOT include a separate `RoomReadState` model or `room_read_states` table; the read cursor MUST live only on `RoomParticipant`. The schema MUST NOT include a `RealtimeOutbox` model. Read-cursor participant rows for workspace rooms MUST use the same model and cascade rules as private/group participants.

#### Scenario: Schema places the cursor on participants
- **WHEN** the Prisma schema for this change is generated
- **THEN** `RoomParticipant.lastReadSequence` defaults to `0` and no `RoomReadState` model exists

#### Scenario: Deleting a room removes cursor rows
- **WHEN** a room is deleted
- **THEN** its participant rows including `lastReadSequence` and `mutedAt` are cascade-deleted
