# Spec Delta

## Purpose

Defines how a signed-in user reads, as a directory, the workspaces and rooms in the projects they belong to plus non-project 1-1 and group rooms; how a project membership admin writes workspaces and rooms; and the participants of private and group rooms.

## ADDED Requirements

### Requirement: Signed-in caller reads the directory
A signed-in caller MUST be able to read one directory that contains every project they have a membership on, each project's workspaces and those workspaces' rooms, and every `PRIVATE` or `GROUP` room where they have a `RoomParticipant` row. Each project item MUST include id, name, slug, the caller's membership role, and nested workspaces. Each workspace item MUST include id, name, slug, and nested rooms. Each workspace room MUST include id, name, slug, and kind `ANNOUNCEMENT` or `CHAT`. Each private or group room MUST include id, kind, `hiddenAt`, `lastReadAt`, and participants as public user fields (`id`, `email`, `name`). A group room MUST also include name and slug. A private room MUST NOT use `Room.name` as the display name; the other participant's public user MUST be present. Projects the caller does not belong to MUST NOT appear. A `PRIVATE` or `GROUP` room the caller does not participate in MUST NOT appear. `ANNOUNCEMENT` and `CHAT` rooms MUST NOT include `RoomParticipant` rows. A request without a valid session MUST be rejected with `401`.

#### Scenario: Member sees nested project rooms
- **WHEN** a signed-in member of project `XXX` has workspace `Genel` with rooms `Duyurular` (`ANNOUNCEMENT`) and `Genel Chat` (`CHAT`)
- **THEN** the directory includes that project, that workspace, and those two rooms with those kinds

#### Scenario: Foreign project is absent
- **WHEN** a signed-in user lists the directory and another project exists they have not joined
- **THEN** that project is absent

#### Scenario: Private room shows the other user
- **WHEN** a signed-in user participates in a `PRIVATE` room with one other user
- **THEN** that room appears with kind `PRIVATE` and the other participant's public user, not the stored room name

#### Scenario: Non-participant private room is absent
- **WHEN** two other users share a `PRIVATE` room
- **THEN** that room is absent from the caller's directory

#### Scenario: Missing session
- **WHEN** a directory request has no valid session
- **THEN** the system responds with `401`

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
A caller whose membership role is `ADMIN` MUST be able to change a workspace name or delete the workspace by project slug and workspace slug. A successful delete MUST remove that workspace, its rooms, and those rooms' messages, MUST respond with `204`, and MUST NOT delete the project or its memberships. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing workspace on a project the caller belongs to MUST produce `404` and `WORKSPACE_NOT_FOUND`. A missing project, or a project the caller has not joined, MUST produce `404` and `PROJECT_NOT_FOUND`.

#### Scenario: Admin renames a workspace
- **WHEN** a membership admin changes workspace `DEV` to `Platform`
- **THEN** the stored name is `Platform` and the slug is regenerated from that name

#### Scenario: Admin deletes a workspace
- **WHEN** a membership admin deletes workspace `Test`
- **THEN** the response is `204` and a later directory omits that workspace and its rooms

#### Scenario: Member cannot delete
- **WHEN** a caller whose membership role is `MEMBER` deletes a workspace
- **THEN** the system responds with `403` and `PROJECT_INSUFFICIENT_ROLE` and the workspace remains

### Requirement: Membership admin creates an announcement or chat room
A caller whose membership role is `ADMIN` MUST be able to create a room on a workspace. The body MUST include a name and a kind of `ANNOUNCEMENT` or `CHAT`, and MUST NOT include a slug, `PRIVATE`, or `GROUP`. Creating a workspace MUST NOT create a room. A successful create MUST persist the room with that workspace id, MUST NOT persist a `RoomParticipant`, and MUST return id, name, slug, and kind. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing workspace MUST produce `404` and `WORKSPACE_NOT_FOUND` when the caller belongs to the project. A request without a valid session MUST be rejected with `401`.

#### Scenario: Admin creates an announcement room
- **WHEN** a membership admin submits name `Pull Request` and kind `ANNOUNCEMENT` on workspace `DEV`
- **THEN** the system creates that room with a generated slug, kind `ANNOUNCEMENT`, and no participants

#### Scenario: Admin creates a chat room
- **WHEN** a membership admin submits name `Dev Chat` and kind `CHAT` on workspace `DEV`
- **THEN** the system creates that room with kind `CHAT` and no participants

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
A caller whose membership role is `ADMIN` MUST be able to change a workspace room's name or delete it. Kind MUST NOT change. A successful delete MUST remove the room and its messages, MUST respond with `204`, and MUST NOT delete the workspace. A caller whose membership role is `MEMBER` MUST be rejected with `403` and `PROJECT_INSUFFICIENT_ROLE`. A missing room on a workspace the caller can see MUST produce `404` and `ROOM_NOT_FOUND`.

#### Scenario: Admin renames a room
- **WHEN** a membership admin changes room `Absences` to `Izinler`
- **THEN** the stored name is `Izinler`, the slug is regenerated, and kind is unchanged

#### Scenario: Admin deletes a room
- **WHEN** a membership admin deletes chat room `Dev Chat`
- **THEN** the response is `204` and a later directory omits that room

#### Scenario: Kind cannot change
- **WHEN** a membership admin includes `kind` in an update body
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and the room is unchanged

### Requirement: Project members see every workspace room on that project
A caller who has a membership on a project MUST be able to read every workspace and every `ANNOUNCEMENT` or `CHAT` room on that project. Membership role MUST NOT hide a workspace or room. A caller with no membership MUST receive `404` and `PROJECT_NOT_FOUND` for that project's workspace and room reads and MUST NOT receive those rooms in the directory.

#### Scenario: Member sees every workspace
- **WHEN** a `MEMBER` of project `XXX` reads the directory and the project has workspaces `Genel`, `DEV`, and `Test`
- **THEN** all three workspaces and their rooms are present

#### Scenario: Non-member cannot read a workspace room
- **WHEN** a signed-in user who is not a member reads a room on that project by id
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

### Requirement: Signed-in caller opens or reuses a private room
A signed-in caller MUST be able to open a `PRIVATE` room with exactly one other user by that user's id. The body MUST include `userId` and MUST NOT include a name, slug, or kind. If a `PRIVATE` room already exists whose only participants are the caller and that user, the system MUST return that room and MUST NOT create another room or another participant row. If none exists, the system MUST create one `Room` with kind `PRIVATE` and empty `workspaceId`, MUST create exactly two `RoomParticipant` rows (caller and target, role `MEMBER`), and MUST return that room. The target MUST be an existing user other than the caller. A missing target MUST produce `404` and `USER_NOT_FOUND` and MUST NOT create a room. A body whose `userId` is the caller MUST be rejected with `422` and `VALIDATION_FAILED`. A request without a valid session MUST be rejected with `401`. Adding or removing a participant on a `PRIVATE` room MUST be rejected with `409` and `ROOM_KIND_INVALID` and MUST leave participants unchanged.

#### Scenario: First open creates two participants
- **WHEN** user A opens a private room with user B and none exists
- **THEN** the system persists one `PRIVATE` room and two participant rows, and returns that room

#### Scenario: Second open reuses the room
- **WHEN** user B later opens a private room with user A
- **THEN** the system returns the same room and does not create a third participant

#### Scenario: Self target is rejected
- **WHEN** a signed-in user opens a private room with their own id
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a room

#### Scenario: Unknown target
- **WHEN** a signed-in user opens a private room with an unknown user id
- **THEN** the system responds with `404` and `USER_NOT_FOUND` and does not create a room

#### Scenario: Cannot add a third participant
- **WHEN** a participant tries to add another user to a `PRIVATE` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID` and the participant count stays 2

### Requirement: Signed-in caller creates a group room
A signed-in caller MUST be able to create a `GROUP` room. The body MUST include a name and a `userIds` list of at least two other existing users, and MUST NOT include a slug or kind. The system MUST create one `Room` with kind `GROUP` and empty `workspaceId`, MUST generate a slug from the name, MUST create a `RoomParticipant` for the caller with role `OWNER`, MUST create a `RoomParticipant` with role `MEMBER` for each listed user, and MUST return that room. Duplicate ids in `userIds`, the caller's own id in `userIds`, or fewer than two other users MUST be rejected with `422` and `VALIDATION_FAILED`. A missing listed user MUST produce `404` and `USER_NOT_FOUND` and MUST NOT create a room. Two groups MAY share the same participant set.

#### Scenario: Create a three-person group
- **WHEN** user A creates a group named `Sprint` with user ids B and C
- **THEN** the system persists one `GROUP` room, A as `OWNER`, B and C as `MEMBER`

#### Scenario: Same three people may open a second group
- **WHEN** user A creates another group named `Yemek` with the same user ids B and C
- **THEN** the system persists a second `GROUP` room

#### Scenario: Two other users are required
- **WHEN** a signed-in user creates a group with only one other user id
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and does not create a room

### Requirement: Group owner adds or removes participants
A caller whose participant role is `OWNER` on a `GROUP` room MUST be able to add an existing user as `MEMBER` and MUST be able to remove a `MEMBER`. Adding a user who is already a participant MUST be rejected with `409` and `ROOM_PARTICIPANT_EXISTS` and MUST NOT create a second row. Removing the last remaining `OWNER` MUST be rejected with `409` and `ROOM_LAST_OWNER`. A `MEMBER` MUST be able to remove only their own participant row (leave). A `MEMBER` adding a user or removing someone else MUST be rejected with `403` and `ROOM_INSUFFICIENT_ROLE`. A caller who is not a participant MUST receive `404` and `ROOM_NOT_FOUND`. After a leave or remove, messages MUST remain. A `GROUP` room MUST NOT change kind when only two participants remain.

#### Scenario: Owner adds a member
- **WHEN** the owner of group `Sprint` adds user D
- **THEN** D has a `MEMBER` participant row and can read that room

#### Scenario: Member leaves
- **WHEN** a `MEMBER` removes their own participant row
- **THEN** that user is absent from a later directory and the room remains for the others

#### Scenario: Member cannot add
- **WHEN** a `MEMBER` adds another user
- **THEN** the system responds with `403` and `ROOM_INSUFFICIENT_ROLE` and the participant list is unchanged

#### Scenario: Two remaining people stay a group
- **WHEN** a group with three people loses one member
- **THEN** kind stays `GROUP` and the room is not a `PRIVATE` room

### Requirement: Participant marks a private or group room read or hidden
A caller who participates in a `PRIVATE` or `GROUP` room MUST be able to set their `lastReadAt` to now and MUST be able to set or clear their `hiddenAt`. Those writes MUST change only that caller's participant row. A workspace `ANNOUNCEMENT` or `CHAT` room MUST reject these writes with `409` and `ROOM_KIND_INVALID`. A non-participant MUST receive `404` and `ROOM_NOT_FOUND`. Hidden rooms MUST still appear in the directory with `hiddenAt` set.

#### Scenario: Mark read
- **WHEN** a participant marks a private room read
- **THEN** that participant's `lastReadAt` is set and the other participant's `lastReadAt` is unchanged

#### Scenario: Hide does not delete
- **WHEN** a participant hides a group room
- **THEN** the directory still includes that room with `hiddenAt` set for the caller, and the other participants still see it

#### Scenario: Workspace room cannot hide
- **WHEN** a project member hides an `ANNOUNCEMENT` room
- **THEN** the system responds with `409` and `ROOM_KIND_INVALID`
