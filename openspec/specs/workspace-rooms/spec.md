# workspace-rooms Specification

## Purpose

Defines how a signed-in user reads the workspaces and rooms in the projects they belong to, plus non-project 1-1 and group rooms, as a directory; how a project membership admin writes workspaces and rooms; and the participants of private and group rooms.

## Requirements

### Requirement: Signed-in caller reads the directory
A signed-in caller MUST be able to read one directory that contains every project they have a membership on, each project's workspaces and those workspaces' rooms, and one `directRooms` list of the `PRIVATE` and `GROUP` rooms where they have a `RoomParticipant` row, including groups they have left. By default a room whose caller `hiddenAt` is set MUST be omitted. With query `includeHidden=true`, hidden `GROUP` rooms MUST be included; a hidden `PRIVATE` room MUST NOT be returned under any query. `includeHidden` MUST accept only `true` or `false`, otherwise `422` and `VALIDATION_FAILED`. Every `directRooms` item MUST include `leftAt` as an ISO timestamp or null. A former participant's group item MUST follow the `group-membership-history` frozen view. The directory MUST NOT include `privateRooms` or `groupRooms`. Each project item MUST include id, name, slug, the caller's membership role, and nested workspaces. Each workspace item MUST include id, name, slug, and nested rooms. Each workspace room MUST include id, name, slug, kind `ANNOUNCEMENT`, `CHAT`, or `PLUGIN`, and `plugin` under the `plugin-rooms` payload rule. A `PLUGIN` room hidden under the `plugin-rooms` visibility rule MUST be omitted. Each `directRooms` item MUST include id, kind `PRIVATE` or `GROUP`, `hiddenAt`, `lastReadAt`, and participants as public user fields (`id`, `email`, `name`, `avatarUpdatedAt`). Every room item MUST include the caller's non-negative `unreadCount`, `lastReadSequence`, and `mutedAt` as an ISO timestamp or null; a `PLUGIN` room's `unreadCount` MUST be zero. A group item MUST also include slug, `name` as its display name under the group display name rule, and `customName` as the stored name or null. A private room MUST NOT use `Room.name` as the display name; the other participant's public user MUST be present as `otherUser`. Projects the caller does not belong to MUST NOT appear. A `PRIVATE` or `GROUP` room the caller does not participate in MUST NOT appear. Directory responses for `ANNOUNCEMENT`, `CHAT`, and `PLUGIN` rooms MUST NOT expose a participant list even though those rooms MAY store `RoomParticipant` rows for the read cursor. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member sees nested project rooms
- **WHEN** a signed-in member of project `XXX` has workspace `Genel` with rooms `Duyurular` (`ANNOUNCEMENT`) and `Genel Chat` (`CHAT`)
- **THEN** the directory includes that project, workspace, both rooms, and the caller's unread count, read sequence, and `mutedAt` for each room

#### Scenario: Plugin room is listed with its type
- **WHEN** workspace `Genel` also has room `Roadmap` of type `board` from enabled `board-plugin`
- **THEN** the directory lists `Roadmap` with kind `PLUGIN`, `plugin` `{ id: "board-plugin", type: "board" }`, unread count zero, and no participant list

#### Scenario: Disabled plugin room is omitted
- **WHEN** `board-plugin` is disabled
- **THEN** the directory does not list `Roadmap`

#### Scenario: Foreign project is absent
- **WHEN** a signed-in user lists the directory and another project exists they have not joined
- **THEN** that project and every room unread count under it are absent

#### Scenario: Private room shows the other user
- **WHEN** a signed-in user participates in a `PRIVATE` room with one other user
- **THEN** that room appears in `directRooms` with kind `PRIVATE`, the other participant's public user instead of the stored room name, and the caller's unread state

#### Scenario: Group room is in the same list
- **WHEN** a signed-in user participates in one `PRIVATE` room and one `GROUP` room
- **THEN** both rooms appear in `directRooms`, the group item has `name` and `customName`, and the response has no `privateRooms` or `groupRooms`

#### Scenario: Non-participant private room is absent
- **WHEN** two other users share a `PRIVATE` room
- **THEN** that room and its unread count are absent from the caller's directory

#### Scenario: Muted room still listed
- **WHEN** the caller has `mutedAt` set on a group room
- **THEN** that room remains in the directory with a non-null `mutedAt` and its unread count

#### Scenario: Missing session
- **WHEN** a directory request has no valid session
- **THEN** the system responds with `401`

#### Scenario: Hidden rooms are omitted by default
- **WHEN** the caller has an archived group and a hidden private room and reads the directory without `includeHidden`
- **THEN** neither room is in `directRooms`

#### Scenario: Include hidden returns groups only
- **WHEN** the same caller reads the directory with `includeHidden=true`
- **THEN** the archived group is present with `hiddenAt` set and the hidden private room is absent

#### Scenario: Left group stays listed
- **WHEN** the caller has left a group and not archived it
- **THEN** it appears in `directRooms` with a non-null `leftAt`

### Requirement: Membership admin creates a workspace
A caller whose membership role is `ADMIN` MUST be able to create a workspace on that project. The body MUST include a name and MUST NOT include a slug. The name MUST be a trimmed string of 1 to 120 characters. Creating a workspace MUST NOT create a room. Creating a project MUST NOT create a workspace. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE` and MUST NOT create a workspace. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. A request without a valid session MUST be rejected with `401`. A successful create MUST return the workspace including id, name, slug, and the project slug.

#### Scenario: Admin creates a workspace
- **WHEN** a membership admin submits name `DEV`
- **THEN** the system creates the workspace with a generated slug and no rooms

#### Scenario: Member cannot create a workspace
- **WHEN** a caller whose membership role is `MEMBER` submits a valid workspace name
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and does not create a workspace

#### Scenario: Client sends a slug
- **WHEN** a membership admin includes `slug` in the create body
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a workspace

#### Scenario: New project has no workspace
- **WHEN** an authenticated user creates a project
- **THEN** that project has no workspaces

### Requirement: Workspace slug is generated from the name
On create, the system MUST generate a slug from the name with the same transliteration and suffix rules as a project slug, unique among workspaces of that project. When an update changes the name, the system MUST generate a new slug from that name with the same rules. A name that produces no slug characters MUST still receive a unique slug that starts with `workspace`. The slug `new` is reserved, so a name that slugifies to `new` MUST receive `new-2` when that suffix is free. Two workspaces on different projects MAY share the same slug. Two workspaces on the same project MUST NOT share a slug.

#### Scenario: Name becomes a slug
- **WHEN** a membership admin creates a workspace named `Genel`
- **THEN** the stored slug is `genel`

#### Scenario: Collision on the same project
- **WHEN** a membership admin creates a second workspace on the same project whose name also slugifies to `genel`
- **THEN** the second workspace slug is `genel-2`

#### Scenario: Same slug on two projects
- **WHEN** two projects each have a workspace named `DEV`
- **THEN** both stored slugs are `dev`

### Requirement: Membership admin updates or deletes a workspace
A caller whose membership role is `ADMIN` MUST be able to change a workspace name or delete the workspace by project slug and workspace slug. A successful delete MUST remove that workspace, its rooms, and those rooms' messages, MUST delete every `File` row and stored object attached to those messages, MUST respond with `204`, and MUST NOT delete the project or its memberships. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing workspace on a project the caller belongs to MUST produce `404` and `WORKSPACE_NOT_FOUND`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`.

#### Scenario: Admin renames a workspace
- **WHEN** a membership admin changes workspace `DEV` to `Platform`
- **THEN** the stored name is `Platform` and the slug is regenerated from that name

#### Scenario: Admin deletes a workspace
- **WHEN** a membership admin deletes workspace `Test`
- **THEN** the response is `204` and a later directory omits that workspace and its rooms

#### Scenario: Admin delete purges attached files
- **WHEN** a membership admin deletes a workspace whose rooms contain messages with attached files
- **THEN** those `File` rows and stored objects are gone

#### Scenario: Member cannot delete
- **WHEN** a caller whose membership role is `MEMBER` deletes a workspace
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and the workspace remains

### Requirement: Membership admin creates an announcement or chat room
A caller whose membership role is `ADMIN` MUST be able to create a room on a workspace. The body MUST include a name and a kind of `ANNOUNCEMENT`, `CHAT`, or `PLUGIN`, and MUST NOT include a slug, `PRIVATE`, or `GROUP`. A `PLUGIN` body MUST also include `pluginId` and `pluginRoomType`; any other kind MUST NOT include them. A `PLUGIN` create whose pair is not registered by a running plugin MUST be rejected with `409` and `PLUGIN_ROOM_TYPE_UNAVAILABLE`. Creating a workspace MUST NOT create a room. A successful create MUST persist the room with that workspace id, MUST store `pluginId` and `pluginRoomType` for a `PLUGIN` room, MUST create a `RoomParticipant` read-cursor row for every current project member with `lastReadSequence` zero, MUST NOT expose those rows in the directory participant list, and MUST return id, name, slug, kind, and `plugin`. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing workspace MUST produce `404` and `WORKSPACE_NOT_FOUND` when the caller belongs to the project. A request without a valid session MUST be rejected with `401`.

#### Scenario: Admin creates an announcement room
- **WHEN** a membership admin submits name `Pull Request` and kind `ANNOUNCEMENT` on workspace `DEV`
- **THEN** the system creates that room with a generated slug, kind `ANNOUNCEMENT`, and a read-cursor participant for each project member

#### Scenario: Admin creates a chat room
- **WHEN** a membership admin submits name `Dev Chat` and kind `CHAT` on workspace `DEV`
- **THEN** the system creates that room with kind `CHAT` and a read-cursor participant for each project member

#### Scenario: Admin creates a plugin room
- **WHEN** `board-plugin` is running with type `board` and a membership admin submits name `Roadmap`, kind `PLUGIN`, `pluginId` `board-plugin`, and `pluginRoomType` `board` on workspace `DEV`
- **THEN** the system creates that room with kind `PLUGIN`, that plugin identity, a read-cursor participant for each project member, and returns `plugin` `{ id: "board-plugin", type: "board" }`

#### Scenario: Unavailable plugin room type
- **WHEN** a membership admin submits kind `PLUGIN` for `board-plugin` type `board` while `board-plugin` is not running
- **THEN** the system responds with `409` and `PLUGIN_ROOM_TYPE_UNAVAILABLE` and does not create a room

#### Scenario: Plugin fields on a chat room
- **WHEN** a membership admin submits kind `CHAT` with a `pluginId`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a room

#### Scenario: Kind PRIVATE is rejected on a workspace
- **WHEN** a membership admin submits kind `PRIVATE` on a workspace
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a room

#### Scenario: Member cannot create a room
- **WHEN** a caller whose membership role is `MEMBER` submits a valid room body
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and does not create a room

### Requirement: Room slug is generated from the name
On create, the system MUST generate a slug from the name with the same transliteration and suffix rules as a project slug, unique among rooms of that workspace. When an update changes the name, the system MUST generate a new slug from that name. A name that produces no slug characters MUST still receive a unique slug that starts with `room`. The slug `new` is reserved. Rooms on different workspaces MAY share the same slug.

#### Scenario: Name becomes a slug
- **WHEN** a membership admin creates a room named `Duyurular`
- **THEN** the stored slug is `duyurular`

#### Scenario: Collision in the same workspace
- **WHEN** a membership admin creates a second room on the same workspace whose name also slugifies to `duyurular`
- **THEN** the second room slug is `duyurular-2`

### Requirement: Membership admin updates or deletes a workspace room
A caller whose membership role is `ADMIN` MUST be able to change a workspace room's name or delete it. Kind MUST NOT change. A successful delete MUST remove the room and its messages, MUST delete every `File` row and stored object attached to those messages, MUST respond with `204`, and MUST NOT delete the workspace. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing room on a workspace the caller can see MUST produce `404` and `ROOM_NOT_FOUND`.

#### Scenario: Admin renames a room
- **WHEN** a membership admin changes room `Absences` to `Izinler`
- **THEN** the stored name is `Izinler`, the slug is regenerated, and kind is unchanged

#### Scenario: Admin deletes a room
- **WHEN** a membership admin deletes chat room `Dev Chat`
- **THEN** the response is `204` and a later directory omits that room

#### Scenario: Admin delete purges attached files
- **WHEN** a membership admin deletes a room that contains a message with an attached file
- **THEN** that `File` row and stored object are gone

#### Scenario: Kind cannot change
- **WHEN** a membership admin includes `kind` in an update body
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the room is unchanged

### Requirement: Project members see every workspace room on that project
A caller who has a membership on a project MUST be able to read every workspace and every `ANNOUNCEMENT` or `CHAT` room on that project, and every `PLUGIN` room on that project that is visible under the `plugin-rooms` visibility rule. Membership role MUST NOT hide a workspace or room. A caller with no membership MUST receive `404` and `PROJECT_NOT_FOUND` for that project's workspace and room reads and MUST NOT receive those rooms in the directory.

#### Scenario: Member sees every workspace
- **WHEN** a `MEMBER` of project `XXX` reads the directory and the project has workspaces `Genel`, `DEV`, and `Test`
- **THEN** all three workspaces and their rooms are present

#### Scenario: Member reads a plugin room
- **WHEN** a `MEMBER` reads a room of enabled `board-plugin` on that project by id
- **THEN** the read succeeds

#### Scenario: Non-member cannot read a workspace room
- **WHEN** a signed-in user who is not a member reads a room on that project by id
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

### Requirement: Signed-in caller opens or reuses a private room
A signed-in caller MUST be able to idempotently open a `PRIVATE` room with exactly one other user through `PUT /rooms/private/:userId`. The request MUST NOT require or accept a body containing a user id, name, slug, or kind. The target MUST be an existing user other than the caller. A missing target MUST produce `404` and `USER_NOT_FOUND`; the caller's own id MUST produce `422` and `VALIDATION_FAILED`; either rejection MUST leave rooms and participants unchanged. A request without a valid session MUST be rejected with `401`.

The operation MUST treat caller and target as an unordered pair and MUST serialize concurrent room resolution for that pair. After serialization it MUST check again for an exact two-participant `PRIVATE` room. If one exists, it MUST reuse that room and MUST NOT create another room or participant. If historical duplicate rooms already exist, it MUST reuse the room with the greatest `updatedAt`, breaking a tie by id descending, and MUST NOT merge or delete duplicates. If no room exists, the operation MUST create one `Room` with kind `PRIVATE` and null `workspaceId`, plus exactly two `RoomParticipant` rows with role `MEMBER` and `lastReadSequence` zero. The caller's new participant MUST have `hiddenAt` null and the target's new participant MUST have `hiddenAt` set to the creation time. Concurrent opens for a pair with no prior room MUST commit at most one new room for that pair.

Opening an existing room MUST clear only the caller's `hiddenAt` when it is set. It MUST NOT change the target's hidden state, either participant's read cursor, or any message. The response MUST be the resulting caller-visible room. Adding or removing a participant on a `PRIVATE` room MUST remain rejected with `409` and `ROOM_KIND_INVALID`.

This change MUST NOT add or alter a Prisma model, field, enum, relation, index, uniqueness constraint, nullability, default, or cascade. It MUST NOT create a migration or backfill, and it MUST NOT clean up historical duplicate rooms.

#### Scenario: First open creates two participants
- **WHEN** user A opens a private room with user B and none exists
- **THEN** the system persists one `PRIVATE` room with A visible, B hidden, and exactly two member participant rows, and returns that room

#### Scenario: Second open reuses the room
- **WHEN** user B later opens a private room with user A
- **THEN** the same room is returned, B's hidden state is cleared, and no room or participant is added

#### Scenario: Target independently opens the empty room
- **WHEN** B deliberately opens the room that A created while B was hidden
- **THEN** B's hidden state is cleared and both users can list the same empty room

#### Scenario: Concurrent opposite opens create one room
- **WHEN** users A and B concurrently open a private room with each other while none exists
- **THEN** both responses identify the same room and only two participant rows are created

#### Scenario: Reopen preserves the peer state
- **WHEN** the caller reopens an existing room that the peer has hidden
- **THEN** only the caller's `hiddenAt` is cleared and the peer's hidden and read state remain unchanged

#### Scenario: Self target is rejected
- **WHEN** a signed-in caller uses their own id in the path
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and creates no room

#### Scenario: Unknown target
- **WHEN** a signed-in caller uses an unknown user id in the path
- **THEN** the system responds with `404` and `USER_NOT_FOUND` and creates no room

#### Scenario: Cannot add a third participant
- **WHEN** a participant tries to add another user to a private room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and the participant count stays two

#### Scenario: Database schema stays unchanged
- **WHEN** this change is applied
- **THEN** no Prisma schema change, migration, data backfill, or duplicate-room cleanup is produced

### Requirement: Signed-in caller creates a group room
A signed-in caller MUST be able to create a `GROUP` room through `POST /rooms/group`. The body MUST include a `userIds` list of at least two other existing users with no upper limit, MAY include `name`, and MUST NOT include a slug or kind. `name`, when present, MUST be trimmed and at most 120 characters; a blank or absent name MUST be stored as null. The system MUST create one `Room` with kind `GROUP` and null `workspaceId`, MUST generate a slug from the name or from base `group` when the name is null, MUST create a `RoomParticipant` for the caller and for each listed user with `lastReadSequence` zero and `hiddenAt` null, MUST write the `GROUP_CREATED` system message, and MUST return that room. Duplicate ids in `userIds`, the caller's own id in `userIds`, or fewer than two other users MUST be rejected with `422` and `VALIDATION_FAILED`. A name longer than 120 characters MUST be rejected with `422` and `VALIDATION_FAILED`. A missing listed user MUST produce `404` and `USER_NOT_FOUND` and MUST NOT create a room. Two groups MAY share the same participant set.

#### Scenario: Create a three-person group
- **WHEN** user A creates a group named `Sprint` with user ids B and C
- **THEN** the system persists one `GROUP` room with stored name `Sprint` and participant rows for A, B, and C

#### Scenario: Create without a name
- **WHEN** user A creates a group with user ids B and C and no name
- **THEN** the stored name is null, the slug starts with `group`, and the response `name` is the derived display name

#### Scenario: Blank name is stored as null
- **WHEN** user A creates a group with name `"   "` and user ids B and C
- **THEN** the stored name is null

#### Scenario: Same three people may open a second group
- **WHEN** user A creates another group named `Yemek` with the same user ids B and C
- **THEN** the system persists a second `GROUP` room

#### Scenario: Two other users are required
- **WHEN** a signed-in user creates a group with only one other user id
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a room

#### Scenario: Large group is accepted
- **WHEN** a signed-in user creates a group with 60 other existing user ids
- **THEN** the system creates the group with 61 participant rows

### Requirement: Participant marks a private or group room read or hidden
A caller who can currently see an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room MUST be able to mark that room read through a supplied message sequence. The write MUST change only that caller's `RoomParticipant.lastReadSequence` and MUST advance monotonically, except that for a former group participant it MUST succeed without changing any value. Omitting the sequence MUST mark through the room's latest committed sequence for compatibility. A supplied sequence greater than the room's latest committed sequence MUST be rejected with `422` and `VALIDATION_FAILED`. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A participant of a `PRIVATE` room MUST additionally be able to set or clear only their own `hiddenAt`. A former participant of a `GROUP` room MUST be able to set or clear only their own `hiddenAt`; an active group participant who sends `hidden` true MUST be rejected with `409` and `ROOM_NOT_LEFT`. A workspace `ANNOUNCEMENT` or `CHAT` room MUST continue to reject hide writes with `409` and `ROOM_KIND_INVALID`. Hidden rooms MUST appear in the directory response only as the `includeHidden` rule allows.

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
- **WHEN** a former participant hides a group room
- **THEN** their directory with `includeHidden=true` still includes that room with `hiddenAt` set, and the other participants are unaffected

#### Scenario: Workspace room cannot hide
- **WHEN** a project member hides an `ANNOUNCEMENT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`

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
The Prisma `RoomParticipant` model MUST gain a nullable `mutedAt` field of type `DateTime` with no default. A null value MUST mean the room is not muted for that participant. A non-null value MUST mean that participant has muted sound for that room. Existing `RoomParticipant` fields except `role`, the `(roomId, userId)` uniqueness, the `userId` index, nullable `lastReadAt`, nullable `hiddenAt`, required `lastReadSequence` default `0`, and cascade deletes on `room` and `user` MUST remain. The schema MUST NOT add a boolean mute column, a mute table, or mute keys in `user_preferences`. The column MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill `mutedAt`; existing rows MUST remain null. Local and development environments MUST apply the schema by hard-resetting the database rather than migrating historical mute state.

#### Scenario: New column shape
- **WHEN** the schema is applied
- **THEN** `room_participants` has nullable `mutedAt` and still has `hiddenAt` and `lastReadSequence`

#### Scenario: Existing participants stay unmuted
- **WHEN** the schema is applied on a database that already has participant rows
- **THEN** those rows have `mutedAt` null

### Requirement: RoomParticipant stores the read cursor
The Prisma `RoomParticipant` model MUST include a required `lastReadSequence` integer field with default `0`. The existing `(roomId, userId)` uniqueness, `userId` index, nullable `lastReadAt`, nullable `hiddenAt`, nullable `mutedAt`, and cascade deletes on `room` and `user` MUST remain. The model MUST NOT have a `role` field. The schema MUST NOT include a separate `RoomReadState` model or `room_read_states` table; the read cursor MUST live only on `RoomParticipant`. The schema MUST NOT include a `RealtimeOutbox` model. Read-cursor participant rows for workspace rooms MUST use the same model and cascade rules as private/group participants.

#### Scenario: Schema places the cursor on participants
- **WHEN** the Prisma schema for this change is generated
- **THEN** `RoomParticipant.lastReadSequence` defaults to `0` and no `RoomReadState` model exists

#### Scenario: Deleting a room removes cursor rows
- **WHEN** a room is deleted
- **THEN** its participant rows including `lastReadSequence` and `mutedAt` are cascade-deleted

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
When a project membership is created, the system MUST create a `RoomParticipant` row for that user on every existing workspace `ANNOUNCEMENT`, `CHAT`, and `PLUGIN` room of that project, with `lastReadSequence` equal to each room's latest committed sequence. When a workspace `ANNOUNCEMENT`, `CHAT`, or `PLUGIN` room is created, the system MUST create a `RoomParticipant` row for every current project member with `lastReadSequence` zero. Those rows MUST exist only to hold the read cursor and per-user settings such as mute; they MUST NOT grant hide behavior, MUST NOT appear in the directory participant list, MUST NOT be the source of an `ANNOUNCEMENT` room GET roster, and MUST NOT replace project membership as the visibility rule for workspace rooms. Private and group rooms KEEP their existing participant lifecycle; new private/group participants MUST start at the room's then-current latest sequence.

#### Scenario: New project member has no historical badge
- **WHEN** a user joins a project whose chat room already has 50 messages
- **THEN** the user can read those messages, has a participant row for that room, and initially has unread count zero for that room

#### Scenario: Later message becomes unread
- **WHEN** another user posts after the new member's read sequence was initialized
- **THEN** that later message increases the new member's unread count

#### Scenario: New workspace room starts members at zero
- **WHEN** a project admin creates a chat room on a workspace with three members
- **THEN** each member has a participant row with `lastReadSequence` zero and unread count zero

#### Scenario: New member gets plugin room rows
- **WHEN** a user joins a project that has a `PLUGIN` room, including one whose plugin is disabled
- **THEN** the user has a participant row on each of those rooms

#### Scenario: Announcement GET does not list leftover cursors
- **WHEN** a former project member still has a cursor row on an announcement room
- **THEN** that user is absent from that room's GET `participants` list

### Requirement: Participant cursor schema is applied without backfill
The `RoomParticipant.lastReadSequence` column and the removal of any separate read-state table MUST be produced only through the API create-only migration script and MUST NOT be hand-edited. This change MUST NOT backfill historical unread state from timestamps or prior tables. Local and development environments MUST apply the schema by hard-resetting the database.

#### Scenario: Cursor column arrives via create-only migration
- **WHEN** the schema migration for participant cursors is produced
- **THEN** it is generated by the create-only script and is not hand-edited

#### Scenario: Hard reset replaces backfill
- **WHEN** this change is applied locally
- **THEN** the database is hard-reset and no unread-state backfill runs

### Requirement: Workspace and room order is persisted
The Prisma `Workspace` model MUST include a required `position` integer field with no default. The Prisma `Room` model MUST include an optional `position` integer field with no default and an optional `archivedAt` timestamp with no default. `Workspace.position` MUST NOT be null. `Room.position` MUST be null for `PRIVATE` and `GROUP` rooms and for an archived workspace room. `Room.position` MUST be a non-negative integer for an `ANNOUNCEMENT`, `CHAT`, or `PLUGIN` room whose `archivedAt` is null. `Room.archivedAt` MUST be null for `PRIVATE` and `GROUP` rooms. No new enum is added. Existing `Workspace` and `Room` relations, primary keys, slug uniqueness, and `onDelete: Cascade` from project to workspace and from workspace to room MUST stay unchanged. The database MUST NOT add a unique constraint on `Workspace.position` or `Room.position`. `Workspace` MUST be indexed by `(projectId, position)` in addition to its existing project and slug indexes. `Room` MUST be indexed by `(workspaceId, position)` in addition to its existing workspace and slug indexes. `Room.archivedAt` MUST NOT gain an index.

The column changes MUST be produced by the API create-only migration script. That generated migration MUST also contain the only hand-written SQL in the file: a backfill, then a `NOT NULL` alteration for `Workspace.position`. The backfill MUST assign each project's workspaces `position` values `0..n-1` in `name` ascending order, breaking ties by `id` ascending. It MUST assign each workspace's `ANNOUNCEMENT` and `CHAT` rooms `position` values `0..n-1` in `name` ascending order, breaking ties by `id` ascending. It MUST leave `PRIVATE` and `GROUP` `position` null and every `archivedAt` null. Local and development databases that already contain workspaces or rooms MUST apply this migration, including the backfill, and MUST NOT hard-reset those rows away.

After every successful create, reorder, archive, or restore, the service MUST leave the affected sibling positions as a dense `0..n-1` sequence. Workspaces of one project are one sibling set. Non-archived `ANNOUNCEMENT`, `CHAT`, and `PLUGIN` rooms of one workspace are one sibling set, including `PLUGIN` rooms that are currently hidden.

#### Scenario: Existing rows keep name order
- **WHEN** the migration runs on a project whose workspaces are `Genel` and `DEV` and whose `DEV` rooms are `Duyurular` and `Genel Chat`
- **THEN** those workspaces and rooms receive dense positions in name order, private and group rooms keep a null position, and every `archivedAt` is null

#### Scenario: Position is not unique in the database
- **WHEN** the Prisma schema for this change is generated
- **THEN** it defines `Workspace.position`, `Room.position`, and `Room.archivedAt` with the nullability above and without a unique constraint on either position

#### Scenario: Plugin room takes part in the order
- **WHEN** a workspace has an active chat room at position `0` and an active plugin room is created
- **THEN** the plugin room's position is `1`

### Requirement: The slug order is reserved
On workspace create and on workspace rename, the slug `order` MUST be reserved with the same suffix rule as `new`. On workspace-room create and on workspace-room rename, the slug `order` MUST be reserved with the same suffix rule as `new`.

#### Scenario: Workspace named order
- **WHEN** a membership admin creates a workspace named `order` and `order` is free
- **THEN** the stored slug is `order-2`

#### Scenario: Room renamed to order
- **WHEN** a membership admin renames a room to a name that slugifies to `order` and `order` is free in that workspace
- **THEN** the stored slug is `order-2`

### Requirement: New workspaces and rooms append
Creating a workspace MUST set `position` to one more than the greatest `position` among that project's workspaces, or `0` when the project has none. Creating an `ANNOUNCEMENT`, `CHAT`, or `PLUGIN` room MUST set `position` to one more than the greatest `position` among that workspace's non-archived rooms, hidden plugin rooms included, or `0` when none exist, and MUST set `archivedAt` null. The successful response MUST include that `position`. A create MUST NOT insert the new row between existing siblings.

#### Scenario: Second workspace is last
- **WHEN** a membership admin creates a workspace on a project that already has one workspace
- **THEN** the new workspace position is greater than the existing workspace position

#### Scenario: Second room is last
- **WHEN** a membership admin creates a room on a workspace that already has one non-archived room
- **THEN** the new room position is greater than the existing room position and `archivedAt` is null

#### Scenario: Hidden plugin room keeps its slot
- **WHEN** a workspace has an active chat room at position `0` and a hidden plugin room at position `1`, and an admin creates a chat room
- **THEN** the new room's position is `2`

### Requirement: Directory exposes order and archive state
`GET /directory` MUST return each project's workspaces ordered by `position` ascending. Each workspace item MUST include its non-negative `position`. Each `ANNOUNCEMENT`, `CHAT`, or `PLUGIN` room item MUST include `archivedAt` as an ISO timestamp or null, and `position` as a non-negative integer or null. Rooms whose `archivedAt` is null MUST appear before rooms whose `archivedAt` is set, and those active rooms MUST be ordered by `position` ascending. Archived rooms of one workspace MUST be ordered by `archivedAt` ascending. An archived room MUST still be present for every project member, unless it is a hidden `PLUGIN` room. `directRooms` items MUST include `archivedAt` null and MUST NOT include a numeric `position`. `directRooms` MUST be ordered by activity time descending, breaking ties by id descending, across both `PRIVATE` and `GROUP` rooms, so the most recently active direct room is first. The activity time MUST be `Room.updatedAt`, except for a group the caller has left, where it MUST be the caller's `leftAt`.

#### Scenario: Active rooms precede archived rooms
- **WHEN** a member reads the directory and one workspace has an active room at position `0` and an older archived room
- **THEN** the active room appears first with a numeric position and null `archivedAt`, and the archived room follows with null `position` and `archivedAt` set

#### Scenario: Member still receives an archived room
- **WHEN** a `MEMBER` reads the directory for a project whose room was archived
- **THEN** that room is present with `archivedAt` set

#### Scenario: Most recently active private room is first
- **WHEN** the caller participates in two private rooms whose `updatedAt` values differ
- **THEN** the directory lists the private room with the greater `updatedAt` first

#### Scenario: Group and private rooms share one order
- **WHEN** the caller participates in a private room and a group room and the group room has the greater `updatedAt`
- **THEN** the directory lists the group room before the private room

#### Scenario: Left group does not move with activity
- **WHEN** others post in a group after the caller left it
- **THEN** that group keeps the position given by the caller's `leftAt`

#### Scenario: Workspace reorder does not affect direct rooms
- **WHEN** a project admin reorders workspaces or workspace rooms
- **THEN** the relative order of `directRooms` continues to follow room activity

### Requirement: Membership admin reorders siblings
A caller whose membership role is `ADMIN` MUST be able to replace the order of one project's workspaces and the order of one workspace's non-archived rooms. The workspace body MUST be `{ workspaceIds }` and the room body MUST be `{ roomIds }`. A body MUST NOT include a slug or a position. `workspaceIds` MUST be exactly the project's workspace ids, each once. `roomIds` MUST be exactly that workspace's non-archived `ANNOUNCEMENT`, `CHAT`, and visible `PLUGIN` room ids, each once. On success the system MUST store positions `0..n-1` in that order, MUST then place the workspace's non-archived hidden `PLUGIN` rooms after them in their earlier relative order, MUST respond with `204`, and MUST NOT change names, slugs, kinds, messages, or `archivedAt`. A duplicate, a missing sibling, an id from another parent, an archived room id, or a hidden plugin room id MUST be rejected with `422` and `VALIDATION_FAILED` and MUST leave positions unchanged. A `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. The workspace reorder route MUST be `PUT /projects/:slug/workspaces/order`. The room reorder route MUST be `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order`.

#### Scenario: Admin reverses two rooms
- **WHEN** a membership admin submits the two active room ids of a workspace in reverse order
- **THEN** the response is `204` and a later directory lists those rooms in that order

#### Scenario: Hidden plugin room moves after the visible ones
- **WHEN** a workspace has visible rooms A and B and a hidden plugin room H, and an admin submits `[B, A]`
- **THEN** the response is `204` and the positions are B `0`, A `1`, H `2`

#### Scenario: Archived id is rejected
- **WHEN** a membership admin includes an archived room id in `roomIds`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and positions stay unchanged

#### Scenario: Member cannot reorder
- **WHEN** a `MEMBER` submits a valid workspace order
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and positions stay unchanged

### Requirement: Membership admin archives and restores a workspace room
A caller whose membership role is `ADMIN` MUST be able to archive one `ANNOUNCEMENT`, `CHAT`, or visible `PLUGIN` room and later restore it. Archive MUST set `archivedAt` to the current time, MUST set `position` null, MUST close the gap in the remaining active positions so they stay dense from `0`, MUST keep the room, its messages, and its read-cursor participants, and MUST NOT change kind, slug, or plugin identity. Restore MUST clear `archivedAt` and MUST append the room at the next active position. Archive of a room that is already archived MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST leave the row unchanged. Restore of a room whose `archivedAt` is null MUST be rejected with `409` and `ROOM_NOT_ARCHIVED` and MUST leave the row unchanged. A `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing room or a hidden `PLUGIN` room MUST produce `404` and `ROOM_NOT_FOUND`. Archive or restore of a `PRIVATE` or `GROUP` room MUST be rejected with `409` and `ROOM_KIND_INVALID`. A project member MUST still be able to read that archived room and list its messages. A successful read of an `ANNOUNCEMENT`, `CHAT`, or `PLUGIN` room MUST include `archivedAt` as an ISO timestamp or null. A successful read of a `PRIVATE` or `GROUP` room MUST include `archivedAt` null. `ROOM_ARCHIVED` and `ROOM_NOT_ARCHIVED` MUST be stable error codes with HTTP status `409`.

#### Scenario: Admin archives a chat
- **WHEN** a membership admin archives chat room `Dev Chat`
- **THEN** `archivedAt` is set, `position` is null, the room's messages remain, and the other active rooms keep a dense position sequence

#### Scenario: Admin archives a plugin room
- **WHEN** a membership admin archives visible plugin room `Roadmap`
- **THEN** `archivedAt` is set, `position` is null, and its `pluginId` and `pluginRoomType` are unchanged

#### Scenario: Admin restores to the end
- **WHEN** a membership admin restores that archived room and the workspace has two active rooms
- **THEN** `archivedAt` is null and the restored room's position is `2`

#### Scenario: Member still reads the archived room
- **WHEN** a project member reads an archived chat room by id and lists its messages
- **THEN** the room read includes `archivedAt` set, and the message list succeeds with the messages that were there before archive

#### Scenario: Member cannot archive
- **WHEN** a `MEMBER` archives a workspace room
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and `archivedAt` stays null

### Requirement: Directory edits notify project members
A successful workspace rename, workspace-room rename, workspace reorder, room reorder, room archive, and room restore MUST emit `directory.changed` to every user who currently has a membership on that project. A rejected write MUST NOT emit it. The event MUST NOT include the new order or the new name; clients reload the directory.

#### Scenario: Rename reaches another member
- **WHEN** a membership admin renames a workspace room
- **THEN** every current project member receives `directory.changed` for that change

#### Scenario: Rejected reorder emits nothing
- **WHEN** a reorder is rejected with `422`
- **THEN** no `directory.changed` event is emitted

### Requirement: Room read returns the visible roster
A caller who can currently see a room MUST receive that room's roster on a successful `GET /rooms/:id`. Each roster item MUST include `userId`, `email`, `name`, and `avatarUpdatedAt`, and MUST NOT include `role`. `avatarUpdatedAt` MUST be an ISO timestamp when that user has an avatar and MUST be null otherwise. The HTTP body MUST NOT include public status or stored availability. The list MUST be ordered by name ascending with null names last, then email ascending, then `userId` ascending. The caller MUST be included when they belong on that roster. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. A request without a valid session MUST be rejected with `401`.

For a `PRIVATE` room the roster MUST be every `RoomParticipant` row on that room. For a `GROUP` room it MUST be every active participant. A former participant of a group MUST receive an empty `participants` list. A room read MUST include `leftAt` as an ISO timestamp or null.

For an `ANNOUNCEMENT` room the roster MUST be every current project `Membership` on that room's project. The roster MUST NOT be built from `RoomParticipant` read-cursor rows. A user whose membership has been removed MUST be absent even if a cursor row remains. A project `MEMBER` MUST receive this roster; the read MUST NOT require project admin. `GET /projects/:slug/members` MUST stay limited to membership admins.

For a `CHAT` room `participants` MUST be an empty array.

A `GROUP` room read MUST include `name` as its display name and `customName` as its stored name or null. Other room kinds MUST include `customName` null.

#### Scenario: Group roster includes roles and avatars
- **WHEN** a participant reads a `GROUP` room that has one participant with an avatar and two without
- **THEN** the response `participants` list contains those three people, each with `avatarUpdatedAt` set or null, and no item has `role`

#### Scenario: Thread roster is current project members
- **WHEN** a project `MEMBER` reads an `ANNOUNCEMENT` room whose project has Ada and Bob as members
- **THEN** `participants` contains Ada and Bob and does not require project admin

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
- **WHEN** a roster is read
- **THEN** it is built from existing `RoomParticipant` and `Membership` rows without a roster-specific table

#### Scenario: Unnamed group read
- **WHEN** a participant reads a group whose stored name is null
- **THEN** the response has `customName` null and `name` equal to the derived display name

### Requirement: Room name is nullable for groups only
The Prisma `Room.name` field MUST become nullable through the create-only migration with no backfill. A `GROUP` room MAY have a null name. `ANNOUNCEMENT`, `CHAT`, and `PRIVATE` rooms MUST always store a non-null name. Existing rows MUST keep their names.

#### Scenario: Existing group keeps its name
- **WHEN** the migration is applied to a database with group `Sprint`
- **THEN** that group's stored name is still `Sprint`

#### Scenario: Workspace room name stays required
- **WHEN** a membership admin creates a chat room
- **THEN** its stored name is non-null

### Requirement: Group display name derives from participants
When a group's stored name is null, its `name` in every API response MUST be derived for the caller: the labels (name when non-blank, otherwise email) of the participants other than the caller in roster order, at most three, joined with `, `, followed by ` +N` when N more remain. When the caller is the only participant, it MUST be the caller's label. A stored name MUST be returned unchanged.

#### Scenario: Three others
- **WHEN** Ada reads an unnamed group with Bora, Cem, and Deniz
- **THEN** the group `name` is `Bora, Cem, Deniz`

#### Scenario: More than three others
- **WHEN** Ada reads an unnamed group with five other participants
- **THEN** the group `name` lists the first three other labels in roster order followed by ` +2`

#### Scenario: Each caller sees others
- **WHEN** Bora reads the same unnamed group
- **THEN** Bora's label is absent and Ada's label is present in the derived name

#### Scenario: Name follows participant changes
- **WHEN** Cem leaves an unnamed group
- **THEN** a later read no longer includes Cem's label in the derived name

### Requirement: Group participant renames a group
Any `GROUP` participant MUST be able to set, change, or clear the name through `PATCH /rooms/:id` with body `{ name }`: a trimmed string of at most 120 characters, or null. Blank MUST be stored as null. A change MUST regenerate the slug (base `group` when null), write `GROUP_RENAMED`, and return the room; an unchanged name MUST return it without writes. A non-group room MUST produce `409` `ROOM_KIND_INVALID`; a non-participant `404` `ROOM_NOT_FOUND`.

#### Scenario: Member renames
- **WHEN** a participant who did not create group `Sprint` renames it to `Release`
- **THEN** the stored name is `Release`, the slug is regenerated, and a `GROUP_RENAMED` message is written

#### Scenario: Clear the name
- **WHEN** a participant sends `{ "name": null }` for group `Release`
- **THEN** the stored name is null and the response `name` is the derived display name

#### Scenario: Private room cannot be renamed
- **WHEN** a participant sends a rename for a `PRIVATE` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and the room is unchanged

#### Scenario: Extra field is rejected
- **WHEN** the body includes `slug` or `kind`
- **THEN** the system responds with `422` and `VALIDATION_FAILED`

### Requirement: Group participant adds a participant
Any `GROUP` participant MUST be able to add one existing user through `POST /rooms/:id/participants` with body `{ userId }`. The new row MUST have null `hiddenAt` and `mutedAt`, and `lastReadSequence` equal to the latest sequence before the `PARTICIPANT_ADDED` message of the same transaction. A current participant MUST produce `409` `ROOM_PARTICIPANT_EXISTS`; an unknown user `404` `USER_NOT_FOUND`; a `PRIVATE` room `409` `ROOM_KIND_INVALID`.

#### Scenario: Any participant adds
- **WHEN** a participant who did not create the group adds user D
- **THEN** D has a participant row and the response is the group room

#### Scenario: Duplicate add
- **WHEN** a participant adds a user who is already a participant
- **THEN** the system responds with `409` and `ROOM_PARTICIPANT_EXISTS` and no row or message is created

#### Scenario: Cannot add a third person to a private room
- **WHEN** a participant adds a user to a `PRIVATE` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and the participant count stays two

### Requirement: New group participants read earlier messages
A user added to a group MUST be able to list and read every message in that group, including messages created before they were added. Only the `PARTICIPANT_ADDED` message for their own addition and later messages by others MUST count toward their unread.

#### Scenario: History is visible
- **WHEN** D is added to a group that already has 40 messages
- **THEN** D can list all 40 earlier messages and the `PARTICIPANT_ADDED` message

#### Scenario: Only the add counts as unread
- **WHEN** D is added to a group that already has 40 messages
- **THEN** D's unread count for that group is 1

### Requirement: Group participant removes a participant or leaves
Any active `GROUP` participant MUST be able to remove another active participant or themselves through `DELETE /rooms/:id/participants/:userId`, responding `204`. Removing another writes `PARTICIPANT_REMOVED`; removing oneself writes `PARTICIPANT_LEFT`. Messages by that user MUST remain. A target who is not an active participant MUST produce `404` `ROOM_PARTICIPANT_NOT_FOUND`; a `PRIVATE` room `409` `ROOM_KIND_INVALID`.

#### Scenario: Any participant removes another
- **WHEN** a participant who did not create the group removes C
- **THEN** C becomes a former participant, C's earlier messages remain, and a `PARTICIPANT_REMOVED` message is written

#### Scenario: Creator leaves
- **WHEN** the user who created a three-person group removes themselves
- **THEN** the response is `204` and the group remains for the other two

#### Scenario: Removed user loses access
- **WHEN** C was removed from a group and then reads that group by id
- **THEN** C receives the frozen read-only view and no access to later activity

#### Scenario: Two remaining people stay a group
- **WHEN** a group with three people loses one participant
- **THEN** kind stays `GROUP` and the room is not a `PRIVATE` room

### Requirement: Leaving never deletes a group
A leave or removal MUST NOT delete the room, its messages, or attached files, including when no active participant remains. Membership writes to one group MUST be serialized so that each departure records its own message and cutoff.

#### Scenario: Last participant leaves
- **WHEN** the only active participant of a group with messages and attached files leaves
- **THEN** the response is `204`, the room, messages, and files remain, and a `PARTICIPANT_LEFT` message is written

#### Scenario: Concurrent last leaves
- **WHEN** the last two active participants leave at the same time
- **THEN** both responses are `204`, the room remains, and the two departures have distinct `leftSequence` values
