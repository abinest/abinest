# Spec Delta

## ADDED Requirements

### Requirement: Workspace and room order is persisted
The Prisma `Workspace` model MUST include a required `position` integer field with no default. The Prisma `Room` model MUST include an optional `position` integer field with no default and an optional `archivedAt` timestamp with no default. `Workspace.position` MUST NOT be null. `Room.position` MUST be null for `PRIVATE` and `GROUP` rooms and for an archived workspace room. `Room.position` MUST be a non-negative integer for an `ANNOUNCEMENT` or `CHAT` room whose `archivedAt` is null. `Room.archivedAt` MUST be null for `PRIVATE` and `GROUP` rooms. No new enum is added. Existing `Workspace` and `Room` relations, primary keys, slug uniqueness, and `onDelete: Cascade` from project to workspace and from workspace to room MUST stay unchanged. The database MUST NOT add a unique constraint on `Workspace.position` or `Room.position`. `Workspace` MUST be indexed by `(projectId, position)` in addition to its existing project and slug indexes. `Room` MUST be indexed by `(workspaceId, position)` in addition to its existing workspace and slug indexes. `Room.archivedAt` MUST NOT gain an index.

The column changes MUST be produced by the API create-only migration script. That generated migration MUST also contain the only hand-written SQL in the file: a backfill, then a `NOT NULL` alteration for `Workspace.position`. The backfill MUST assign each project's workspaces `position` values `0..n-1` in `name` ascending order, breaking ties by `id` ascending. It MUST assign each workspace's `ANNOUNCEMENT` and `CHAT` rooms `position` values `0..n-1` in `name` ascending order, breaking ties by `id` ascending. It MUST leave `PRIVATE` and `GROUP` `position` null and every `archivedAt` null. Local and development databases that already contain workspaces or rooms MUST apply this migration, including the backfill, and MUST NOT hard-reset those rows away.

After every successful create, reorder, archive, or restore, the service MUST leave the affected sibling positions as a dense `0..n-1` sequence. Workspaces of one project are one sibling set. Non-archived `ANNOUNCEMENT` and `CHAT` rooms of one workspace are one sibling set.

#### Scenario: Existing rows keep name order
- **WHEN** the migration runs on a project whose workspaces are `Genel` and `DEV` and whose `DEV` rooms are `Duyurular` and `Genel Chat`
- **THEN** those workspaces and rooms receive dense positions in name order, private and group rooms keep a null position, and every `archivedAt` is null

#### Scenario: Position is not unique in the database
- **WHEN** the Prisma schema for this change is generated
- **THEN** it defines `Workspace.position`, `Room.position`, and `Room.archivedAt` with the nullability above and without a unique constraint on either position

### Requirement: The slug order is reserved
On workspace create and on workspace rename, the slug `order` MUST be reserved with the same suffix rule as `new`. On workspace-room create and on workspace-room rename, the slug `order` MUST be reserved with the same suffix rule as `new`.

#### Scenario: Workspace named order
- **WHEN** a membership admin creates a workspace named `order` and `order` is free
- **THEN** the stored slug is `order-2`

#### Scenario: Room renamed to order
- **WHEN** a membership admin renames a room to a name that slugifies to `order` and `order` is free in that workspace
- **THEN** the stored slug is `order-2`

### Requirement: New workspaces and rooms append
Creating a workspace MUST set `position` to one more than the greatest `position` among that project's workspaces, or `0` when the project has none. Creating an `ANNOUNCEMENT` or `CHAT` room MUST set `position` to one more than the greatest `position` among that workspace's non-archived rooms, or `0` when none exist, and MUST set `archivedAt` null. The successful response MUST include that `position`. A create MUST NOT insert the new row between existing siblings.

#### Scenario: Second workspace is last
- **WHEN** a membership admin creates a workspace on a project that already has one workspace
- **THEN** the new workspace position is greater than the existing workspace position

#### Scenario: Second room is last
- **WHEN** a membership admin creates a room on a workspace that already has one non-archived room
- **THEN** the new room position is greater than the existing room position and `archivedAt` is null

### Requirement: Directory exposes order and archive state
`GET /directory` MUST return each project's workspaces ordered by `position` ascending. Each workspace item MUST include its non-negative `position`. Each `ANNOUNCEMENT` or `CHAT` room item MUST include `archivedAt` as an ISO timestamp or null, and `position` as a non-negative integer or null. Rooms whose `archivedAt` is null MUST appear before rooms whose `archivedAt` is set, and those active rooms MUST be ordered by `position` ascending. Archived rooms of one workspace MUST be ordered by `archivedAt` ascending. An archived room MUST still be present for every project member. `PRIVATE` and `GROUP` items MUST include `archivedAt` null and MUST NOT include a numeric `position`. Their relative order MUST stay unchanged by workspace or room reorder.

#### Scenario: Active rooms precede archived rooms
- **WHEN** a member reads the directory and one workspace has an active room at position `0` and an older archived room
- **THEN** the active room appears first with a numeric position and null `archivedAt`, and the archived room follows with null `position` and `archivedAt` set

#### Scenario: Member still receives an archived room
- **WHEN** a `MEMBER` reads the directory for a project whose room was archived
- **THEN** that room is present with `archivedAt` set

### Requirement: Membership admin reorders siblings
A caller whose membership role is `ADMIN` MUST be able to replace the order of one project's workspaces and the order of one workspace's non-archived rooms. The workspace body MUST be `{ workspaceIds }` and the room body MUST be `{ roomIds }`. A body MUST NOT include a slug or a position. `workspaceIds` MUST be exactly the project's workspace ids, each once. `roomIds` MUST be exactly that workspace's non-archived `ANNOUNCEMENT` and `CHAT` room ids, each once. On success the system MUST store positions `0..n-1` in that order, MUST respond with `204`, and MUST NOT change names, slugs, kinds, messages, or `archivedAt`. A duplicate, a missing sibling, an id from another parent, or an archived room id MUST be rejected with `422` and `VALIDATION_FAILED` and MUST leave positions unchanged. A `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`. The workspace reorder route MUST be `PUT /projects/:slug/workspaces/order`. The room reorder route MUST be `PUT /projects/:slug/workspaces/:workspaceSlug/rooms/order`.

#### Scenario: Admin reverses two rooms
- **WHEN** a membership admin submits the two active room ids of a workspace in reverse order
- **THEN** the response is `204` and a later directory lists those rooms in that order

#### Scenario: Archived id is rejected
- **WHEN** a membership admin includes an archived room id in `roomIds`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and positions stay unchanged

#### Scenario: Member cannot reorder
- **WHEN** a `MEMBER` submits a valid workspace order
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and positions stay unchanged

### Requirement: Membership admin archives and restores a workspace room
A caller whose membership role is `ADMIN` MUST be able to archive one `ANNOUNCEMENT` or `CHAT` room and later restore it. Archive MUST set `archivedAt` to the current time, MUST set `position` null, MUST close the gap in the remaining active positions so they stay dense from `0`, MUST keep the room, its messages, and its read-cursor participants, and MUST NOT change kind or slug. Restore MUST clear `archivedAt` and MUST append the room at the next active position. Archive of a room that is already archived MUST be rejected with `409` and `ROOM_ARCHIVED` and MUST leave the row unchanged. Restore of a room whose `archivedAt` is null MUST be rejected with `409` and `ROOM_NOT_ARCHIVED` and MUST leave the row unchanged. A `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing room MUST produce `404` and `ROOM_NOT_FOUND`. Archive or restore of a `PRIVATE` or `GROUP` room MUST be rejected with `409` and `ROOM_KIND_INVALID`. A project member MUST still be able to read that archived room and list its messages. A successful read of an `ANNOUNCEMENT` or `CHAT` room MUST include `archivedAt` as an ISO timestamp or null. A successful read of a `PRIVATE` or `GROUP` room MUST include `archivedAt` null. `ROOM_ARCHIVED` and `ROOM_NOT_ARCHIVED` MUST be stable error codes with HTTP status `409`.

#### Scenario: Admin archives a chat
- **WHEN** a membership admin archives chat room `Dev Chat`
- **THEN** `archivedAt` is set, `position` is null, the room's messages remain, and the other active rooms keep a dense position sequence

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
