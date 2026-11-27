# Spec Delta

## ADDED Requirements

### Requirement: Project row offers an admin actions menu

A project row whose membership role is `ADMIN` MUST show one actions menu trigger and MUST NOT show separate edit or add-workspace controls. A `MEMBER` MUST NOT see the trigger. Opening the menu MUST NOT toggle the branch or change the route. The menu MUST list, in order, Invite people, Add workspace, Edit (Done editing while that project's edit mode is on), and Manage members. Manage members MUST open `/projects/:slug/members`.

#### Scenario: Admin opens the menu

- **WHEN** a project admin activates the actions menu trigger on a project row
- **THEN** the menu lists Invite people, Add workspace, Edit, and Manage members, the branch does not toggle, and the route stays unchanged

#### Scenario: Member has no menu

- **WHEN** a `MEMBER` views a project row
- **THEN** that row shows no actions menu trigger, no edit control, and no add-workspace control

#### Scenario: Manage members opens the members screen

- **WHEN** a project admin chooses Manage members from the project's actions menu
- **THEN** the panel opens `/projects/:slug/members` for that project

#### Scenario: Edit item reflects edit mode

- **WHEN** a project admin opens the actions menu while that project's edit mode is on
- **THEN** the edit item reads Done editing

## MODIFIED Requirements

### Requirement: Project admins add a workspace or a room from the directory

A project admin MUST be able to create a workspace on that project from a name by choosing Add workspace in the project row's actions menu, which MUST open a dialog with the name form. A workspace row in that project MUST show a separate control that creates a room on that workspace from a name and a kind of `ANNOUNCEMENT` or `CHAT`. The panel MUST label `ANNOUNCEMENT` as a thread. Those controls MUST NOT toggle the branch. A `MEMBER` MUST NOT see them. The control MUST stay busy until the write settles. On failure, the form MUST show the active-locale message for that error code. On success, the directory MUST include the new row, the workspace dialog MUST close, and the panel MUST show a short-lived acknowledgement that names the create.

#### Scenario: Admin adds a workspace

- **WHEN** a project admin chooses Add workspace from that project's actions menu and submits a workspace name
- **THEN** the dialog closes, the directory shows the new workspace, and the route stays unchanged

#### Scenario: Member does not see the add control

- **WHEN** a project member views that project in the directory
- **THEN** the project row has no actions menu and the workspace rows have no add control

### Requirement: Each project has its own edit mode

A project admin MUST be able to turn edit mode on for one project by choosing Edit in that project's actions menu. A `MEMBER` MUST NOT be able to. Choosing it MUST NOT toggle the branch and MUST NOT change the route. While edit mode is on, the project row MUST show a visible Done control, and choosing Done there or Done editing in the menu MUST turn edit mode off. Turning on another project's edit mode MUST turn the previous project's edit mode off. While edit mode is on, workspace rows of that project MUST be reorderable among themselves, and active room rows MUST be reorderable among the active rooms of their own workspace. A drop MUST NOT move a room into another workspace or another project. A successful drop MUST persist that sibling order, keep the control busy until the write settles, show a short-lived acknowledgement, and keep edit mode on. A failed drop MUST restore the previous order and show the active-locale message for that error code. While one project's edit mode is on, another project's rows MUST NOT be reorderable.

#### Scenario: Admin starts edit mode

- **WHEN** a project admin chooses Edit from that project's actions menu
- **THEN** that project's workspaces and active rooms can be reordered, the project row shows a Done control, and the route stays unchanged

#### Scenario: Admin leaves edit mode from the row

- **WHEN** a project admin activates the Done control on a project row whose edit mode is on
- **THEN** edit mode turns off and the Done control disappears

#### Scenario: Member has no edit control

- **WHEN** a `MEMBER` views a project row
- **THEN** that row has no edit control and no actions menu

#### Scenario: A second project replaces the first

- **WHEN** a user who is admin of two projects chooses Edit on the second project while the first is in edit mode
- **THEN** only the second project stays in edit mode
