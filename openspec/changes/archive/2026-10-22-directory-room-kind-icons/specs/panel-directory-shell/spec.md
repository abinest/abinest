# Spec Delta

## ADDED Requirements

### Requirement: Workspace room rows distinguish thread and chat

Each workspace room row MUST show a kind icon before the room name. An `ANNOUNCEMENT` row MUST show a thread icon. A `CHAT` row MUST show a chat icon, and that icon MUST differ from the thread icon. The icon MUST be named with the active-locale label the panel already uses for that kind: thread for `ANNOUNCEMENT`, chat for `CHAT`. The room name MUST stay visible. The unread badge MUST stay on the row. `PRIVATE` and `GROUP` rows MUST NOT show these kind icons. Workspace rooms MUST stay in one list under the workspace, without a kind heading.

#### Scenario: Thread and chat rows use different icons

- **WHEN** a signed-in member views a workspace that has one `ANNOUNCEMENT` room and one `CHAT` room
- **THEN** the thread row shows a thread icon named with the active-locale thread label, the chat row shows a different chat icon named with the active-locale chat label, and both rows still show their room names

#### Scenario: Unread badge stays beside the name

- **WHEN** a workspace chat room has a nonzero unread count
- **THEN** that row shows the chat icon, the room name, and the unread badge

#### Scenario: Direct and group rows stay unlabeled by kind icon

- **WHEN** a signed-in member views a visible private room and a visible group room
- **THEN** those rows show their existing labels and do not show the thread or chat kind icon

#### Scenario: Kind icon does not change navigation

- **WHEN** a signed-in member selects a thread room row or a chat room row
- **THEN** the panel opens `/rooms/:roomId` for that room
