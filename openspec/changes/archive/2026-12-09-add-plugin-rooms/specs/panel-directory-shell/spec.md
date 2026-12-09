# Spec Delta

## MODIFIED Requirements

### Requirement: Project admins add a workspace or a room from the directory

A project admin MUST be able to create a workspace on that project from a name by choosing Add workspace in the project row's actions menu, which MUST open a dialog with the name form. A workspace row in that project MUST show a separate control that creates a room on that workspace from a name and a kind of `ANNOUNCEMENT`, `CHAT`, or an available plugin room type. The panel MUST label `ANNOUNCEMENT` as a thread. A plugin room type MUST be offered only when it is listed by the room types endpoint and its plugin has a loaded room renderer for that type, and MUST be labeled with that renderer's translated `label`. When that label equals another choice's label, the plugin choice MUST also show its plugin id; the `ANNOUNCEMENT` and `CHAT` labels MUST stay unchanged. Those controls MUST NOT toggle the branch. A `MEMBER` MUST NOT see them. The control MUST stay busy until the write settles. On failure, the form MUST show the active-locale message for that error code. On success, the directory MUST include the new row, the workspace dialog MUST close, and the panel MUST show a short-lived acknowledgement that names the create.

#### Scenario: Admin adds a workspace

- **WHEN** a project admin chooses Add workspace from that project's actions menu and submits a workspace name
- **THEN** the dialog closes, the directory shows the new workspace, and the route stays unchanged

#### Scenario: Admin adds a plugin room

- **WHEN** `board-plugin` is running, its panel entry registered a `board` renderer labeled `Board`, and a project admin picks `Board` and submits name `Roadmap`
- **THEN** the directory shows `Roadmap` under that workspace

#### Scenario: Plugin room types with the same label

- **WHEN** `board-plugin` and `kanban-plugin` each offer a room type labeled `Board`
- **THEN** the choices read `Board (board-plugin)` and `Board (kanban-plugin)`

#### Scenario: Type without a renderer is not offered

- **WHEN** `board-plugin` is running with room type `board` but its panel entry registers no `board` renderer
- **THEN** the room kind choices do not include that type

#### Scenario: Member does not see the add control

- **WHEN** a project member views that project in the directory
- **THEN** the project row has no actions menu and the workspace rows have no add control

### Requirement: Workspace room rows distinguish thread and chat

Each workspace room row MUST show a kind icon before the room name. An `ANNOUNCEMENT` row MUST show a thread icon. A `CHAT` row MUST show a chat icon, and that icon MUST differ from the thread icon. A `PLUGIN` row MUST show the `icon` of its loaded room renderer, named with that renderer's translated `label`; without a loaded renderer it MUST show a generic plugin icon named with the active-locale plugin label. The thread and chat icons MUST be named with the active-locale label the panel already uses for that kind: thread for `ANNOUNCEMENT`, chat for `CHAT`. The room name MUST stay visible. The unread badge MUST stay on the row. `PRIVATE` and `GROUP` rows MUST NOT show these kind icons. Workspace rooms MUST stay in one list under the workspace, without a kind heading.

#### Scenario: Thread and chat rows use different icons

- **WHEN** a signed-in member views a workspace that has one `ANNOUNCEMENT` room and one `CHAT` room
- **THEN** the thread row shows a thread icon named with the active-locale thread label, the chat row shows a different chat icon named with the active-locale chat label, and both rows still show their room names

#### Scenario: Plugin row uses the renderer icon

- **WHEN** a signed-in member views a workspace with a `board` room of a loaded `board-plugin`
- **THEN** that row shows the board renderer's icon named `Board` and the room name

#### Scenario: Plugin row without a renderer

- **WHEN** the same room is listed but `board-plugin`'s panel entry did not load
- **THEN** that row shows the generic plugin icon and the room name

#### Scenario: Unread badge stays beside the name

- **WHEN** a workspace chat room has a nonzero unread count
- **THEN** that row shows the chat icon, the room name, and the unread badge

#### Scenario: Direct and group rows stay unlabeled by kind icon

- **WHEN** a signed-in member views a visible private room and a visible group room
- **THEN** those rows show their existing labels and do not show the thread or chat kind icon

#### Scenario: Kind icon does not change navigation

- **WHEN** a signed-in member selects a thread room row, a chat room row, or a plugin room row
- **THEN** the panel opens `/rooms/:roomId` for that room
