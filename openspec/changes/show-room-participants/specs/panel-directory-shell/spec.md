# Spec Delta

## ADDED Requirements

### Requirement: Group and thread rooms show a read-only roster drawer
Opening `/rooms/:roomId` for a `GROUP` or `ANNOUNCEMENT` room MUST offer one header control that opens a right-side drawer listing that room's roster from the successful room read. A `GROUP` header MUST keep the stacked faces (at most three) and the member count, and that control MUST activate the drawer. An `ANNOUNCEMENT` header MUST show the member count as that control. Stacked faces MUST use each participant's `avatarUpdatedAt` the same way other room faces do. The drawer MUST list every roster person with an inert avatar, the name when it is non-blank and the email otherwise, and the compact shared public-status indicator. A `GROUP` row whose `role` is `OWNER` MUST show an owner label in the active locale. An `ANNOUNCEMENT` row MUST NOT show a project membership role. The list MUST follow the room payload order. The drawer MUST NOT offer add, remove, leave, search, or a control that opens a private room. Activating a listed person MUST NOT change the route. Dismissing the drawer MUST close it and MUST NOT change the route. A `CHAT` or `PRIVATE` room MUST NOT show this control or this drawer. An archived `GROUP` or `ANNOUNCEMENT` room MUST still offer the drawer. The control MUST have an accessible name in the active locale that names the roster. While the viewport is narrower than 1024px, this drawer MUST remain a right-side overlay and MUST NOT replace the left directory drawer.

#### Scenario: Group header opens the drawer
- **WHEN** a participant activates the group header faces or member count
- **THEN** a right-side drawer lists every group participant with avatar, label, compact public status, and an owner label on each `OWNER`

#### Scenario: Thread header shows a count and opens the drawer
- **WHEN** a project member opens an announcement room with five project members and activates the member count
- **THEN** the header shows that count and the right-side drawer lists those five people without a project role label

#### Scenario: Chat and private stay without a roster drawer
- **WHEN** the caller opens a `CHAT` room or a `PRIVATE` room
- **THEN** the header does not offer the roster control and no roster drawer is shown

#### Scenario: Drawer does not manage membership
- **WHEN** the roster drawer is open
- **THEN** it has no add, remove, or leave control and activating a row does not open a private room

#### Scenario: Archived thread still lists members
- **WHEN** the caller opens an archived announcement room
- **THEN** the roster control remains and the drawer lists the current project members

#### Scenario: Narrow viewport keeps both drawers
- **WHEN** the viewport is narrower than 1024px and the caller opens the roster drawer
- **THEN** the roster is a right-side overlay and the directory still opens only from the existing left-edge control

## MODIFIED Requirements

### Requirement: Directory and room identity rows show public status
Visible Direct rows MUST show the other participant's public status with the compact shared indicator. A `PRIVATE` room header MUST show that peer's public status with compact indicator and localized text. A `GROUP` room header MUST show public status on each stacked face that represents a participant. When the group or thread roster drawer is open, each listed person MUST show that compact indicator. The first message, thread-root, and thread-reply avatar in an author run MUST show that author's public status; later messages in the same run MUST NOT repeat it. Private-user search results MUST show each listed user's public status. Workspace room rows MUST NOT show a user presence indicator. The panel MUST watch the user ids currently visible on those surfaces and MUST replace the watch set when the visible set changes.

#### Scenario: Direct row shows the peer
- **WHEN** a visible private room's other participant is publicly `AVAILABLE`
- **THEN** that Direct row shows the compact Available indicator

#### Scenario: Private header names the status
- **WHEN** the caller opens a private room whose peer is publicly `AWAY`
- **THEN** the room header shows the compact Away indicator and the localized Away text

#### Scenario: Author run shows status once
- **WHEN** two consecutive chat messages from the same author are shown
- **THEN** only the first avatar in that run includes the presence indicator

#### Scenario: Workspace rooms stay without people status
- **WHEN** the directory lists a chat room
- **THEN** that workspace room row does not show a user presence indicator

#### Scenario: Direct row shows the peer
- **WHEN** a visible private room's other participant is publicly `AVAILABLE`
- **THEN** that Direct row shows the compact Available indicator

#### Scenario: Private header names the status
- **WHEN** the caller opens a private room whose peer is publicly `AWAY`
- **THEN** the room header shows the compact Away indicator and the localized Away text

#### Scenario: Author run shows status once
- **WHEN** two consecutive chat messages from the same author are shown
- **THEN** only the first avatar in that run includes the presence indicator

#### Scenario: Workspace rooms stay without people status
- **WHEN** the directory lists a chat room
- **THEN** that workspace room row does not show a user presence indicator

#### Scenario: Roster drawer shows status
- **WHEN** the caller opens the roster drawer for a group whose member is publicly `BUSY`
- **THEN** that member's row shows the compact Busy indicator
