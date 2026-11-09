# Spec Delta

## ADDED Requirements

### Requirement: Workspace room GET includes active plugin ids
A successful `GET /rooms/:id` for a visible `ANNOUNCEMENT` or `CHAT` room MUST include `activePluginIds` as an array of catalog plugin ids that are installed and not disabled for that room's project, in stable ascending id order. A successful GET for a visible `PRIVATE` or `GROUP` room MUST include `activePluginIds` as an empty array. The field MUST NOT include uninstalled ids or ids disabled for that project. A caller who cannot see the room MUST receive `404` and `ROOM_NOT_FOUND`. Directory project items MUST NOT be required to repeat this array.

#### Scenario: Chat with poll on
- **WHEN** a project member reads a chat room whose project has `poll` installed and not disabled
- **THEN** `activePluginIds` is `["poll"]`

#### Scenario: Chat with poll disabled
- **WHEN** that project's admin has disabled `poll` and a member reads the same room
- **THEN** `activePluginIds` is an empty array

#### Scenario: Private room has no plugins
- **WHEN** a participant reads a `PRIVATE` room while `poll` is installed
- **THEN** `activePluginIds` is an empty array
