# Spec Delta

## MODIFIED Requirements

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
