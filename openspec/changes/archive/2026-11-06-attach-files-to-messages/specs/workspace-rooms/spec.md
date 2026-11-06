# Spec Delta

## MODIFIED Requirements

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
