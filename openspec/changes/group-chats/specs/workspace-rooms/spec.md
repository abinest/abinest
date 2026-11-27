## MODIFIED Requirements

### Requirement: Signed-in caller reads the directory
A signed-in caller MUST be able to read one directory that contains every project they have a membership on, each project's workspaces and those workspaces' rooms, and one `directRooms` list of the `PRIVATE` and `GROUP` rooms where they have a `RoomParticipant` row, including groups they have left. By default a room whose caller `hiddenAt` is set MUST be omitted. With query `includeHidden=true`, hidden `GROUP` rooms MUST be included; a hidden `PRIVATE` room MUST NOT be returned under any query. `includeHidden` MUST accept only `true` or `false`, otherwise `422` and `VALIDATION_FAILED`. Every `directRooms` item MUST include `leftAt` as an ISO timestamp or null. A former participant's group item MUST follow the `group-membership-history` frozen view. The directory MUST NOT include `privateRooms` or `groupRooms`. Each project item MUST include id, name, slug, the caller's membership role, and nested workspaces. Each workspace item MUST include id, name, slug, and nested rooms. Each workspace room MUST include id, name, slug, and kind `ANNOUNCEMENT` or `CHAT`. Each `directRooms` item MUST include id, kind `PRIVATE` or `GROUP`, `hiddenAt`, `lastReadAt`, and participants as public user fields (`id`, `email`, `name`, `avatarUpdatedAt`). Every room item MUST include the caller's non-negative `unreadCount`, `lastReadSequence`, and `mutedAt` as an ISO timestamp or null. A group item MUST also include slug, `name` as its display name under the group display name rule, and `customName` as the stored name or null. A private room MUST NOT use `Room.name` as the display name; the other participant's public user MUST be present as `otherUser`. Projects the caller does not belong to MUST NOT appear. A `PRIVATE` or `GROUP` room the caller does not participate in MUST NOT appear. Directory responses for `ANNOUNCEMENT` and `CHAT` rooms MUST NOT expose a participant list even though those rooms MAY store `RoomParticipant` rows for the read cursor. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member sees nested project rooms
- **WHEN** a signed-in member of project `XXX` has workspace `Genel` with rooms `Duyurular` (`ANNOUNCEMENT`) and `Genel Chat` (`CHAT`)
- **THEN** the directory includes that project, workspace, both rooms, and the caller's unread count, read sequence, and `mutedAt` for each room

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

### Requirement: Directory exposes order and archive state
`GET /directory` MUST return each project's workspaces ordered by `position` ascending. Each workspace item MUST include its non-negative `position`. Each `ANNOUNCEMENT` or `CHAT` room item MUST include `archivedAt` as an ISO timestamp or null, and `position` as a non-negative integer or null. Rooms whose `archivedAt` is null MUST appear before rooms whose `archivedAt` is set, and those active rooms MUST be ordered by `position` ascending. Archived rooms of one workspace MUST be ordered by `archivedAt` ascending. An archived room MUST still be present for every project member. `directRooms` items MUST include `archivedAt` null and MUST NOT include a numeric `position`. `directRooms` MUST be ordered by activity time descending, breaking ties by id descending, across both `PRIVATE` and `GROUP` rooms, so the most recently active direct room is first. The activity time MUST be `Room.updatedAt`, except for a group the caller has left, where it MUST be the caller's `leftAt`.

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Signed-in caller searches users with private-room context
**Reason**: Person pickers need a general user search without private-room context, and the panel never used the room field.
**Migration**: Use `GET /people?search=` from the `people-search` capability, then open a private room with `PUT /rooms/private/:userId`.

### Requirement: Group owner adds or removes participants
**Reason**: Group participants no longer have roles; every participant manages membership equally and can leave.
**Migration**: See "Group participant adds a participant", "Group participant removes a participant or leaves", "Leaving never deletes a group", and the `group-membership-history` capability. Clients must stop handling `ROOM_INSUFFICIENT_ROLE` and `ROOM_LAST_OWNER`, which are removed from `ErrorCode`.
