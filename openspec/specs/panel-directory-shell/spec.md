# panel-directory-shell Specification

## Purpose

Defines how a signed-in user sees the project, workspace and room directory in the left column, and opens the existing pages and the message screen by room kind in the shared content frame on the right.

## Requirements

### Requirement: Directory lists the caller's visible tree

The directory MUST load `GET /directory` for the signed-in user. It MUST show each project, that project's workspaces in `position` order, and those workspaces' non-archived `ANNOUNCEMENT` and `CHAT` rooms in `position` order. An empty workspace MUST still appear under its project. It MUST show every visible `directRooms` item in the `Direct` section in response order: a `PRIVATE` room by the other participant's name, and a `GROUP` room by its `name` with a group icon. The directory MUST NOT render a separate groups section. While the archive control is off, a `PRIVATE` or `GROUP` room whose `hiddenAt` is set MUST NOT appear, and the directory MUST be requested without hidden rooms. While it is on, the panel MUST request `includeHidden=true` and MUST show each hidden `GROUP` room in the `Direct` section, visually distinct; a hidden `PRIVATE` room MUST NOT appear. A workspace room whose `archivedAt` is set MUST NOT appear while the archive control is off. While the archive control is on, each archived workspace room MUST appear under its own workspace after that workspace's active rooms, visually distinct from an active room, and MUST still show its unread badge when `unreadCount` is greater than zero. A `PRIVATE` room MUST NOT use a room name as its label. While the directory read is pending, the directory MUST show in-column pending text. When the read fails, the directory MUST show the active-locale message for that error code and MUST NOT present an empty tree as success.

#### Scenario: Member sees a project branch and a direct room

- **WHEN** a signed-in member belongs to a project that has a workspace with one chat room and also participates in one visible private room
- **THEN** the directory shows that project, that workspace, that chat room, and the private room labeled with the other participant's name

#### Scenario: Groups are listed under Direct

- **WHEN** the directory response has a group room between two private rooms in `directRooms`
- **THEN** the `Direct` section shows the group in that position with its name and group icon, and no separate groups heading is shown

#### Scenario: Hidden room is omitted

- **WHEN** a private or group room in the directory response has `hiddenAt` set and the archive control is off
- **THEN** that room does not appear in the directory

#### Scenario: Archived group shows with the control on

- **WHEN** the caller turns the archive control on and has an archived group
- **THEN** the panel requests the directory with `includeHidden=true` and that group appears in `Direct`, visually distinct from an unarchived one

#### Scenario: Live updates reach both directory views

- **WHEN** an unread or mute update arrives and the caller then toggles the archive control
- **THEN** both views show the updated value

#### Scenario: Directory failure stays in the column

- **WHEN** the directory read fails
- **THEN** the directory shows the active-locale message for that error code

#### Scenario: Archived room stays hidden until the control is on

- **WHEN** the directory response includes a chat room with `archivedAt` set and the archive control is off
- **THEN** that chat room does not appear in the directory

### Requirement: Project and workspace rows only toggle their branch

Selecting a project row MUST expand or collapse that project's workspaces and MUST NOT change the route. Selecting a workspace row MUST expand or collapse that workspace's rooms and MUST NOT change the route. A project row and a workspace row MUST show a prefix icon for the collapsed state and a different prefix icon for the expanded state. Selecting an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room row MUST open `/rooms/:roomId` for that room, except while that project's edit mode is active. While a project's edit mode is active, selecting one of that project's workspace room rows MUST NOT change the route. Selecting a `PRIVATE` or `GROUP` room row MUST still open `/rooms/:roomId` while an edit mode is active.

#### Scenario: Project row does not navigate

- **WHEN** a signed-in user selects a project row
- **THEN** that project's branch toggles and the route stays unchanged

#### Scenario: Room row opens the room

- **WHEN** a signed-in user selects a chat, thread, private, or group room row
- **THEN** the panel opens `/rooms/:roomId` for that room

#### Scenario: Edit mode keeps the workspace room closed

- **WHEN** a project admin selects a workspace room row while that project's edit mode is active
- **THEN** the route stays unchanged

### Requirement: Narrow viewport keeps the directory in a drawer

When the viewport is narrower than 1024px, the directory column MUST be hidden and MUST open from a single control at the leading edge of the content frame as a left drawer. That control MUST be the only shell control in the content frame and MUST NOT be a bar of search, mention, notification, theme, or locale controls. The drawer MUST show the activity rail and the side bar with the active view, in the same arrangement as the wide column. Switching views inside the drawer MUST keep the drawer open. Selecting a room that opens a route, activating a mention row that opens a route, or selecting a destination from the account menu, MUST close that drawer. Selecting a workspace room while its project's edit mode is active MUST leave the drawer open. When the viewport is at least 1024px, the directory MUST stay visible, the drawer MUST be closed, and the content-frame control MUST be absent. The directory footer MUST be inside the drawer on a narrow viewport and inside the visible column on a wide viewport. Command or Control together with K MUST still open the search dialog while that drawer is closed.

#### Scenario: Narrow screen opens the directory from the top bar

- **WHEN** a signed-in user on a viewport narrower than 1024px uses the directory control at the leading edge of the content frame
- **THEN** the directory opens as a left drawer and the content frame shows no top bar

#### Scenario: The drawer shows the rail

- **WHEN** a signed-in user on a viewport narrower than 1024px opens the drawer
- **THEN** the drawer shows the activity rail beside the side bar with the active view

#### Scenario: Switching views keeps the drawer open

- **WHEN** a signed-in user activates the Mentions item in the open drawer
- **THEN** the drawer stays open, shows the mention list, and the route stays unchanged

#### Scenario: Choosing a room closes the drawer

- **WHEN** a signed-in user selects a room from the open drawer
- **THEN** the panel opens that room and the drawer closes

#### Scenario: A mention permalink closes the drawer

- **WHEN** a signed-in user activates a mention row that opens a message permalink from the open drawer
- **THEN** the panel opens that permalink and the drawer closes

#### Scenario: Choosing a footer destination closes the drawer

- **WHEN** a signed-in user selects Profile, Projects, Time, or Users from the account menu in the open drawer
- **THEN** the panel opens that destination and the drawer closes

#### Scenario: Edit mode keeps the drawer open

- **WHEN** a project admin selects a workspace room in the open drawer while that project's edit mode is active
- **THEN** the drawer stays open and the route stays unchanged

#### Scenario: Wide viewport hides the content-frame control

- **WHEN** a signed-in user views the shell at 1024px or wider
- **THEN** the directory stays visible and the content frame has no directory control

#### Scenario: Shortcut opens search while the drawer is closed

- **WHEN** a signed-in user on a viewport narrower than 1024px presses Command or Control together with K while the drawer is closed and focus is not in an editable field
- **THEN** the search dialog opens

### Requirement: Each route owns its page layout

The authenticated shell MUST render the active route inside `NLayoutContent`. That route MUST render its own title, its description when the screen has one, and its leading actions when the screen has them. The shell MUST NOT move those actions into a shared frame. Project, time, user, and room screens MUST follow this. The panel route MUST follow the panel-route landing instead of showing a welcome card.

#### Scenario: Dashboard title sits on the dashboard

- **WHEN** a signed-in user opens the panel route and the directory has no active workspace room
- **THEN** the content frame shows the setup guide and does not show the welcome card

#### Scenario: Panel route does not show the welcome card

- **WHEN** a signed-in user opens the panel route and the directory has an active workspace room
- **THEN** the content frame does not show the welcome card

#### Scenario: Project detail keeps its leading links

- **WHEN** a signed-in user opens a project
- **THEN** the project screen shows its title and the leading links that screen already had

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

### Requirement: Chat, private, and group rooms share one stream
Opening `/rooms/:roomId` for a `CHAT`, `PRIVATE`, or `GROUP` room MUST show that room's messages as one stream. The page title MUST be the room name for `CHAT` and `GROUP`, and the other participant's name for `PRIVATE`. Messages on screen MUST read oldest at the top and newest at the bottom. The first view MUST show the newest page. When more older messages exist, the user MUST be able to load them, and those messages MUST appear above the messages already shown. Each message MUST show its author label, a time label, its body, and its attachments below the body under the `message-attachments` capability. The author label MUST be the author's name when present, and the author's email otherwise. The first message in a run from the same author MUST show one avatar. That avatar and the author label MUST be person-profile hotspots. Later messages in that run MUST NOT repeat the avatar. The stream MUST fill the remaining page height. When the `CHAT` room is not archived, the composer MUST stay at the bottom of the page. The message field and the send control MUST sit on one row and MUST align with each other vertically. The composer MUST accept a body and pending files. It MUST NOT offer a title. A blank body MUST NOT be sent unless at least one pending file is in the rail. Submitting a valid payload MUST show that body and pending files at the bottom of the stream before the write settles and MUST leave the composer empty and editable. The send control MUST NOT show a busy state for that send and MUST stay able to submit another valid payload. A draft typed after the submit MUST remain when that send settles. When the write succeeds, the server message MUST appear once at the bottom of the stream. The panel MUST NOT show a short-lived acknowledgement for that send. A failed send MUST keep the outgoing row in the stream with the active-locale error code and a retry control, and MUST NOT show that error in the composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` on that screen and MUST NOT show a composer. An archived `CHAT` room MUST show the same stream and MUST NOT show a composer.

#### Scenario: Chat opens on the newest messages
- **WHEN** a project member opens a chat room that has more than one page of messages
- **THEN** the stream shows the newest page with the latest message at the bottom and offers a way to load older messages above

#### Scenario: Member sends a body
- **WHEN** a project member submits a non-blank body in a chat, private, or group room
- **THEN** the body appears at the bottom of the stream before the write settles, the composer is empty and editable, and the send control is not busy

#### Scenario: A draft typed during the send remains
- **WHEN** a project member submits a non-blank body, types a new draft while that send is in flight, and the send then succeeds
- **THEN** the new draft remains in the composer and one copy of the sent message remains at the bottom of the stream

#### Scenario: Blank body is not sent
- **WHEN** a project member submits an empty body and has no pending files
- **THEN** the panel does not send a message

#### Scenario: Missing room stays on the screen
- **WHEN** a signed-in user opens a room they cannot see
- **THEN** the screen shows the active-locale message for `ROOM_NOT_FOUND` and no composer

#### Scenario: Archived chat has no composer
- **WHEN** a project member opens a chat room whose `archivedAt` is set
- **THEN** the screen shows that room's messages and no composer

#### Scenario: File-only send appears in the stream
- **WHEN** a project member submits an empty body with one pending file in a chat room
- **THEN** that outgoing row appears at the bottom with the file preview before the write settles

#### Scenario: Confirmed image sits under the body
- **WHEN** a chat message has a PNG attachment
- **THEN** the stream shows that image below the body

### Requirement: Thread room lists threads and replies in place
Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an avatar, and a time label above its title, MUST show its body when the body is non-empty, and MUST show its attachments below the body under the `message-attachments` capability. A horizontal rule MUST separate that root from its replies. Each reply MUST show an avatar, its author label, a time label, its body, and its attachments. Those avatars and author labels MUST be person-profile hotspots. Each thread title MUST be a link to `/rooms/:roomId/messages/:rootId` for that root. Each thread MUST also show a separate visible control, named in the active locale, that is a link to the same path. Activating the title or that control MUST open that permalink. Activating “show all”, the reply control, a reply composer, or an edit control MUST NOT change the route. When the room is not archived, the post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. When the room is not archived, a horizontal rule on the thread MUST offer a reply control that opens a body-only composer that also accepts pending files. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body and its pending files. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer. An archived `ANNOUNCEMENT` room MUST show the same thread list, including the title and open-thread links, and MUST NOT show the post control or a reply control.

#### Scenario: Thread list separates roots
- **WHEN** a project member opens a thread room that has two threads
- **THEN** the screen shows the two threads, newest first, as separate blocks, and stays on `/rooms/:roomId`

#### Scenario: Title opens the thread permalink
- **WHEN** a project member on `/rooms/:roomId` activates a thread title
- **THEN** the panel opens `/rooms/:roomId/messages/:rootId` for that root

#### Scenario: Open control opens the thread permalink
- **WHEN** a project member on `/rooms/:roomId` activates the separate open-thread control on a thread
- **THEN** the panel opens `/rooms/:roomId/messages/:rootId` for that root

#### Scenario: Older replies open above the latest
- **WHEN** a project member opens a thread that has more than three replies and chooses to show all
- **THEN** the three latest replies stay visible and the older replies appear above them, and the route stays unchanged

#### Scenario: Member posts a root
- **WHEN** a project member opens the post control and submits a title and an optional body
- **THEN** the new thread appears above the confirmed threads before the write settles, the post form closes, and the post control is not busy

#### Scenario: Member sends a reply
- **WHEN** a project member submits a non-blank reply on a thread
- **THEN** the reply appears among that thread's replies before the write settles, the reply field is empty and editable, and the reply control is not busy

#### Scenario: Archived thread room has no post control
- **WHEN** a project member opens a thread room whose `archivedAt` is set
- **THEN** the screen shows that room's threads and neither a post control nor a reply control

#### Scenario: Thread root shows an attached image
- **WHEN** a thread root has a PNG attachment
- **THEN** that block shows the image below the body

#### Scenario: File-only reply
- **WHEN** a project member submits an empty reply body with one pending file
- **THEN** that reply appears among the thread's replies with the file preview before the write settles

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

### Requirement: Everyone can reveal archived rooms

The Directory view header MUST show one archive control at its trailing side. The control MUST stay visible while the tree scrolls. Every signed-in user MUST see it, including a user who is a `MEMBER` on every project and a user with no projects. Activating it MUST reveal archived workspace rooms already present in the directory response and MUST NOT change the route, MUST NOT send a request, and MUST NOT change private or group rooms. Activating it again MUST hide those archived rooms. The control MUST show a pressed state while archived rooms are revealed.

#### Scenario: Member reveals an archived room

- **WHEN** a project member activates the archive control and the directory contains an archived chat room
- **THEN** that room appears under its workspace and the route stays unchanged

#### Scenario: Second activation hides archived rooms

- **WHEN** a signed-in user activates the archive control while it is pressed
- **THEN** archived workspace rooms disappear from the tree and active rooms remain

#### Scenario: The archive control sits in the Directory header

- **WHEN** a signed-in user views the Directory view
- **THEN** the archive control is at the trailing side of the Directory header and not in the masthead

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

### Requirement: Edit mode archives, restores, and renames

While a project's edit mode is on, each of that project's workspace rows and each of its active room rows MUST offer a separate control that opens a dialog containing the current name. The dialog MUST NOT include a slug or a room kind. Saving a valid name MUST use the existing workspace or room name update, keep the save control busy until the write settles, close the dialog on success, show a short-lived acknowledgement, and leave edit mode on. A blank name MUST NOT be sent. A failure MUST remain in the dialog as the active-locale message for that error code. Closing the dialog MUST leave edit mode on. While edit mode is on, each active workspace room row MUST offer an archive control. A successful archive MUST remove that room from the active list, or show it as archived when the archive control is on, and MUST leave edit mode on. While edit mode and the archive control are both on, each archived room row MUST offer a restore control. A successful restore MUST place that room at the end of its workspace's active rooms. Archive and restore failures MUST show the active-locale message for that error code and MUST leave the row unchanged. A `MEMBER` MUST NOT see rename, archive, or restore controls.

#### Scenario: Admin renames from the dialog

- **WHEN** a project admin opens the name dialog for a workspace room, replaces the name, and saves
- **THEN** the directory shows the new name, the dialog closes, and edit mode stays on

#### Scenario: Admin archives from the row

- **WHEN** a project admin archives a room while that project's edit mode is on and the archive control is off
- **THEN** that room disappears from the active list and edit mode stays on

#### Scenario: Admin restores to the end

- **WHEN** a project admin restores an archived room while edit mode and the archive control are both on
- **THEN** that room appears at the end of its workspace's active rooms

### Requirement: Directory changes from other members refresh the tree

When the signed-in user receives `directory.changed` for a project in the directory, the panel MUST reload the directory and show the resulting names, order, and archive state. The archive control's pressed state and any active edit mode MUST stay as they were.

#### Scenario: Another admin's reorder arrives

- **WHEN** a signed-in member receives `directory.changed` after another admin reorders a workspace's rooms
- **THEN** the directory shows that new room order without changing the archive control

### Requirement: Directory footer pins a categorized account menu

The directory column MUST pin a footer below the scrolling view body. The footer MUST stay visible while the view body scrolls and while the user switches views. The footer MUST show one account trigger that fills the footer, with no notification control beside it. The trigger MUST show an avatar, the shared presence indicator for the caller's raw availability, and the signed-in user's name when that name is non-blank, and the email otherwise. A label that does not fit MUST be truncated. When `avatarUpdatedAt` is set, the avatar MUST be a same-origin image from `GET /auth/me/avatar` whose address includes a cache-busting query derived from `avatarUpdatedAt`. When `avatarUpdatedAt` is null, the avatar MUST show initials taken from the name when the name is non-blank, and from the email otherwise. The trigger MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The accessible name MUST include the label the trigger shows and the localized availability name.

Activating the trigger MUST open one menu upward. The menu MUST show the same avatar as the trigger beside the signed-in email, the active-locale platform role label, and the caller's current raw availability, and then these groups with labels in the active locale: a status group containing `AVAILABLE`, `AWAY`, `BUSY`, `DO_NOT_DISTURB`, and `INVISIBLE`; an account group containing Profile, a work group containing Projects and Time, and a preferences group containing the theme control and the locale control. When the platform role is `ADMIN`, the menu MUST also show an admin group containing Users between the work group and the preferences group. A signed-in `USER` MUST NOT see the admin group or Users. Sign out MUST appear below the groups, MUST NOT sit inside a group, and MUST span the full width of the menu along its bottom edge. Selecting an availability MUST call `PATCH /auth/me/status`, MUST keep the menu open, MUST keep the selected control busy until the write settles, MUST show in-flow error text on failure, and MUST show a short-lived success acknowledgement on success. Changing availability MUST NOT change the route.

Profile MUST open `/profile`. Projects MUST open `/projects`. Time MUST open `/time`. Users MUST open `/users`. The current destination MUST show a selected state on its row: Profile on `/profile`; Projects on `/projects`, `/projects/new`, `/projects/:slug`, and `/projects/:slug/members`; Time on `/time`; Users on `/users` and `/users/:id`. No account-menu entry MUST open the panel route. The directory MUST NOT show Dashboard, Projects, Time, or Users as rows under the tree. The footer MUST NOT show a separate pages icon or a separate admin icon.

Changing the theme control or the locale control MUST NOT close the menu and MUST NOT change the route. Choosing sign out MUST end the session, show the active-locale signed-out acknowledgement, and open the login screen.

#### Scenario: Trigger shows the name and initials

- **WHEN** a signed-in user whose name is non-blank and whose `avatarUpdatedAt` is null views the directory footer
- **THEN** the trigger shows that name and initials taken from the name

#### Scenario: Trigger shows the avatar image

- **WHEN** a signed-in user whose `avatarUpdatedAt` is set views the directory footer
- **THEN** the trigger's avatar is a same-origin image from `GET /auth/me/avatar` with a cache-busting query derived from `avatarUpdatedAt`

#### Scenario: Trigger shows own availability

- **WHEN** a signed-in user whose stored availability is `INVISIBLE` views the directory footer
- **THEN** the trigger's presence indicator uses the localized Appear offline name

#### Scenario: Member does not see the admin group

- **WHEN** a signed-in user whose platform role is `USER` opens the account menu
- **THEN** the menu shows the status choices, Profile, Projects, Time, the theme control, the locale control, and sign out, and it does not show Users

#### Scenario: Admin opens users from the account menu

- **WHEN** a signed-in user whose platform role is `ADMIN` selects Users from the account menu
- **THEN** the panel opens `/users` and the Users row shows a selected state

#### Scenario: Work group opens time

- **WHEN** a signed-in user selects Time from the account menu
- **THEN** the panel opens `/time` and the Time row shows a selected state

#### Scenario: Account group opens profile

- **WHEN** a signed-in user selects Profile from the account menu
- **THEN** the panel opens `/profile`

#### Scenario: Status write keeps the menu open

- **WHEN** a signed-in user selects Away in the open account menu and the write succeeds
- **THEN** the stored availability becomes `AWAY`, the menu stays open, and the route stays unchanged

#### Scenario: Theme change keeps the menu open

- **WHEN** a signed-in user changes the theme control inside the open account menu
- **THEN** the menu stays open and the route stays unchanged

#### Scenario: Sign out returns to login

- **WHEN** a signed-in user chooses sign out from the account menu
- **THEN** the session ends and the panel opens the login screen

#### Scenario: Footer stays put while the tree scrolls

- **WHEN** a signed-in user scrolls the directory tree
- **THEN** the footer remains visible

#### Scenario: Footer stays put across views

- **WHEN** a signed-in user switches from Directory to Notifications
- **THEN** the footer with the account trigger remains in the same place

#### Scenario: Footer has no separate icon menus

- **WHEN** a signed-in user views the directory footer
- **THEN** the footer shows the account trigger and does not show a pages icon, an admin icon, or a notification control

### Requirement: Panel route opens the first active workspace room

Opening the panel route MUST read the signed-in user's directory. While that read is pending, the content frame MUST show pending text and MUST NOT show the setup guide or change the route. When the read fails, the content frame MUST show the active-locale message for that error code and MUST NOT show the setup guide or change the route. When the directory contains an active workspace room, the panel MUST open `/rooms/:roomId` for the first one and MUST NOT show the setup guide. The first active workspace room is the first `ANNOUNCEMENT` or `CHAT` room whose `archivedAt` is null, walking projects in directory order, each project's workspaces in `position` order, and each workspace's active rooms in `position` order. A `PRIVATE` room, a `GROUP` room, and a room whose `archivedAt` is set MUST NOT be that target. Opening `/projects`, `/time`, `/users`, or `/rooms/:roomId` MUST NOT run this landing.

#### Scenario: First chat in name order opens

- **WHEN** a signed-in user opens the panel route and the directory lists project Alpha before project Beta, and only Beta has an active chat room
- **THEN** the panel opens `/rooms/:roomId` for Beta's chat room

#### Scenario: Archived and direct rooms are skipped

- **WHEN** a signed-in user opens the panel route and the directory's first workspace has only an archived chat, a visible private room is also present, and a later workspace has an active thread room
- **THEN** the panel opens `/rooms/:roomId` for that thread room

#### Scenario: Pending read does not show the guide

- **WHEN** a signed-in user opens the panel route while the directory read is pending
- **THEN** the content frame shows pending text and does not show the setup guide

#### Scenario: Another route stays put

- **WHEN** a signed-in user opens `/time` while the directory contains an active workspace room
- **THEN** the panel stays on `/time`

### Requirement: Panel route guides setup until a workspace room exists

When the panel route's directory read succeeds and no active workspace room exists, the content frame MUST show a setup guide in the active locale and MUST NOT show a welcome card. The guide MUST offer one current step. When the directory has no project, that step MUST be a project form with a name and an optional description, for every signed-in user who can create projects. When the public `access.projectCreation` is `admins` and the user's platform role is not `ADMIN`, that step MUST instead explain that they need an invitation to a project and MUST NOT show a write form. A successful project create MUST stay on the panel route, include the new project in the directory, and advance the guide to the workspace step for that project. It MUST NOT open the project screen. When the caller is membership `ADMIN` of a project in the directory, the guide MUST target the first such project in directory order. When that project has no workspace, the step MUST be a workspace name form. A successful workspace create MUST stay on the panel route and advance the guide to the room step for that project's first workspace. When that project has a workspace, the step MUST be a room form with a name and a kind of `CHAT` or `ANNOUNCEMENT`, starting on `CHAT`. A successful room create MUST open `/rooms/:roomId` for the created room. A blank name MUST NOT be sent. Each invalid field MUST show a message in the active locale and MUST NOT send the request. A failed write MUST keep the current step and show the active-locale message for that error code. The submit control MUST stay busy until the write settles. When every project in the directory has membership role `MEMBER` for the caller, the guide MUST explain that a project admin has to add the workspace or room and MUST NOT show a write form.

#### Scenario: Empty directory asks for a project

- **WHEN** `access.projectCreation` is `everyone` and a signed-in user whose platform role is `USER` opens the panel route and the directory has no project
- **THEN** the guide shows the project form

#### Scenario: Restricted creation asks for an invitation

- **WHEN** `access.projectCreation` is `admins` and a signed-in user whose platform role is `USER` opens the panel route and the directory has no project
- **THEN** the guide explains that they need an invitation to a project and shows no write form

#### Scenario: Admin keeps the project form

- **WHEN** `access.projectCreation` is `admins` and a signed-in platform `ADMIN` opens the panel route and the directory has no project
- **THEN** the guide shows the project form

#### Scenario: Creating a project advances to the workspace step

- **WHEN** a signed-in user submits a valid project name from the guide
- **THEN** the panel stays on the panel route and the guide shows the workspace form for that project

#### Scenario: Creating the first room opens it

- **WHEN** a project admin submits a room name from the guide's room step
- **THEN** the panel opens `/rooms/:roomId` for the created room

#### Scenario: A member of an empty project sees no form

- **WHEN** a signed-in user whose only project membership is `MEMBER` opens the panel route and that project has no active workspace room
- **THEN** the guide does not show a write form

#### Scenario: Blank project name is not sent

- **WHEN** a signed-in user submits a blank project name from the guide
- **THEN** the name field shows a message in the active locale and no project is created

### Requirement: A message permalink opens the room focused on that message
Opening `/rooms/:roomId/messages/:messageId` MUST read the message by id. When the message's `roomId` differs from the path room, the panel MUST replace the location with `/rooms/:actualRoomId/messages/:messageId` and MUST focus there. An unknown message MUST show the active-locale message for `MESSAGE_NOT_FOUND` and MUST NOT show a composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` and MUST NOT show a composer. For a `CHAT`, `PRIVATE`, or `GROUP` room, the panel MUST show the same room screen as `/rooms/:roomId` for that room, focused on that message. For an `ANNOUNCEMENT` room, the panel MUST show the isolated thread that contains that message and MUST NOT show that room's thread list. Opening `/rooms/:roomId` without a message id MUST keep the existing newest-page chat stream and the in-place thread list.

#### Scenario: Chat permalink stays on the message path
- **WHEN** a project member opens `/rooms/:roomId/messages/:messageId` for a chat message in that room
- **THEN** the panel stays on that path and focuses that message in the chat stream

#### Scenario: Announcement permalink hides the thread list
- **WHEN** a project member opens `/rooms/:roomId/messages/:messageId` for a message in an `ANNOUNCEMENT` room that has other threads
- **THEN** the panel stays on that path and does not show those other threads

#### Scenario: Wrong room in the path is replaced
- **WHEN** a project member opens `/rooms/:otherRoomId/messages/:messageId` and that message belongs to another visible room
- **THEN** the panel replaces the location with `/rooms/:actualRoomId/messages/:messageId` and focuses that message

#### Scenario: Unknown message
- **WHEN** a signed-in user opens `/rooms/:roomId/messages/:messageId` for an id that does not exist
- **THEN** the screen shows the active-locale message for `MESSAGE_NOT_FOUND` and no composer

#### Scenario: Selecting a thread on the room route stays put
- **WHEN** a project member on `/rooms/:roomId` activates show-all, the reply control, or an edit control on a thread
- **THEN** the route stays `/rooms/:roomId`

### Requirement: A chat permalink is an around window with a live strip
Opening a message permalink in a `CHAT`, `PRIVATE`, or `GROUP` room MUST NOT walk from the newest page down to that message. The stream MUST show at most 20 older committed messages, then the focused message, then at most 20 newer committed messages. When older messages exist beyond that window, a control above the window MUST load the next older page above. When newer committed messages exist between the window and the room tip, a control below the window MUST load the next newer page below. Messages that arrive after that landing MUST appear in a separate live strip below the newer control, not inside the around window, until a newer page meets those live messages. The focused message MUST be scrolled into view and visually distinguished. When the focused message is already the newest committed message, the newer control MUST be absent and later live messages MUST append below it. An archived room MUST use the same window and MUST NOT show a composer. Opening `/rooms/:roomId` MUST still show the newest page first with only an older-load control.

#### Scenario: Old chat message opens a window, not the whole tail
- **WHEN** a project member opens a chat permalink whose message is older than the newest page
- **THEN** the stream shows up to 20 messages older than it, that message, up to 20 newer messages, a newer-load control when more newer committed messages exist, and does not show every message from that message through the current tip as one walk

#### Scenario: Live messages stay below the gap
- **WHEN** a newer message is committed after the member landed on a chat permalink that still has newer committed messages beyond the window
- **THEN** that new message appears in the live strip below the newer-load control and not adjacent to the focused message

#### Scenario: Newest message has no newer control
- **WHEN** a project member opens a chat permalink for the room's newest committed message
- **THEN** the stream shows older context and that message, and has no newer-load control

### Requirement: A thread permalink focuses the root or the reply
Opening a message permalink in an `ANNOUNCEMENT` room MUST show only the thread that contains the message, using the same thread block as the list (author, title, body, attachments, replies, and reply control when the room is not archived). Every reply in that thread MUST be loaded. The panel MUST NOT show other threads in that room and MUST NOT show the new-thread post control. When the message is a root, that root MUST be scrolled into view and visually distinguished. When the message is a reply, the panel MUST show that reply and MUST scroll to that reply and distinguish it. The route MUST remain `/rooms/:roomId/messages/:messageId`. The screen MUST offer a back control, named with the existing back-to-threads copy in the active locale, that opens `/rooms/:roomId` for that room. An archived thread room MUST still show that isolated thread that way and MUST NOT show a post control or a reply control.

#### Scenario: Root permalink focuses the thread
- **WHEN** a project member opens a permalink for a thread root
- **THEN** that thread is the only thread on screen, distinguished, other threads in the room are absent, the new-thread post control is absent, and the path still includes that message id

#### Scenario: Reply permalink reveals the reply
- **WHEN** a project member opens a permalink for a reply that is not among the three latest replies
- **THEN** that reply is visible, distinguished, other threads in the room are absent, and the path still includes that reply id

#### Scenario: Back returns to the thread list
- **WHEN** a project member on an announcement permalink activates the back control
- **THEN** the panel opens `/rooms/:roomId` for that room and shows that room's thread list

#### Scenario: Archived isolated thread has no reply control
- **WHEN** a project member opens a permalink in a thread room whose `archivedAt` is set
- **THEN** the isolated thread is on screen and neither a post control nor a reply control is shown

#### Scenario: Isolated thread shows attachments
- **WHEN** a project member opens a permalink for a thread whose root has an attached PNG
- **THEN** that isolated thread shows the image below the body

### Requirement: A confirmed message time label copies its permalink
Each confirmed chat, private, group, thread-root, and thread-reply message MUST expose its time label as a link to `/rooms/:roomId/messages/:messageId` for that message. Activating the time label MUST copy the absolute URL (origin plus that path) to the clipboard, MUST show a short-lived acknowledgement in the active locale that names the copy, and MUST NOT change the route. A pending outbox row MUST NOT expose that link. Opening the link in a new browsing context MUST open that permalink.

#### Scenario: Time label copies the chat permalink
- **WHEN** a project member activates the time label of a confirmed chat message
- **THEN** the clipboard contains the absolute `/rooms/:roomId/messages/:messageId` URL for that message and a short-lived acknowledgement names the copy

#### Scenario: Time label copies without navigating
- **WHEN** a project member on `/rooms/:roomId` activates the time label of a confirmed thread root
- **THEN** the clipboard contains that root's absolute permalink, a short-lived acknowledgement names the copy, and the route stays `/rooms/:roomId`

#### Scenario: Pending row has no permalink
- **WHEN** a chat message is still in the outbox
- **THEN** that row's time label is not a permalink

### Requirement: Own confirmed messages offer a hover edit control
On a confirmed message the signed-in user authored, in a room whose `archivedAt` is null, hovering the message row MUST show an edit control at the far right of that row. The control MUST have an accessible name in the active locale. The control MUST NOT appear on another author's message, on an outbox or in-flight row, or in an archived room. Activating it MUST put the matching composer into edit mode for that message. The source row MUST stay visually marked as the edit target until edit mode ends. A room, including a `PRIVATE` or `GROUP` room, MUST allow at most one edit mode at a time; starting another edit MUST replace the target and the loaded text. Touch-only gestures and a keyboard-only edit control that appears without hover are out of scope.

#### Scenario: Author sees the control on hover
- **WHEN** a member hovers their own confirmed chat message in a non-archived room
- **THEN** an edit control appears at the far right of that row

#### Scenario: Other author's row has no control
- **WHEN** a member hovers a confirmed message they did not author
- **THEN** no edit control appears on that row

#### Scenario: Archived room has no control
- **WHEN** a member views their own message in a room whose `archivedAt` is set
- **THEN** no edit control appears

#### Scenario: Outbox row has no control
- **WHEN** a member hovers an in-flight or failed outgoing row
- **THEN** no edit control appears on that row

### Requirement: Confirmed chat messages offer a hover reply control
On a confirmed message in a `CHAT`, `PRIVATE`, or `GROUP` room whose `archivedAt` is null, hovering the message row MUST show a reply control at the far right of that row. The control MUST have an accessible name in the active locale. The control MUST appear on the caller's own confirmed messages and on another author's confirmed messages. The control MUST NOT appear on an outbox or in-flight row, or in an archived room. Activating it MUST put the stream composer into quote mode for that message. Touch-only gestures and a keyboard-only reply control that appears without hover are out of scope.

#### Scenario: Hover shows reply on another author's row
- **WHEN** a member hovers a confirmed chat message they did not author in a non-archived room
- **THEN** a reply control appears at the far right of that row

#### Scenario: Hover shows reply on own row
- **WHEN** a member hovers their own confirmed chat message in a non-archived room
- **THEN** a reply control appears on that row

#### Scenario: Archived room has no reply control
- **WHEN** a member views a confirmed message in a room whose `archivedAt` is set
- **THEN** no reply control appears

#### Scenario: Outbox row has no reply control
- **WHEN** a member hovers an in-flight or failed outgoing row
- **THEN** no reply control appears on that row

### Requirement: A quoted chat row shows one quote layer
A confirmed or outgoing `CHAT`, `PRIVATE`, or `GROUP` message whose `parentId` is set MUST show one quote bar above its body with the quoted author's label and the `replyTo` body preview. The bar MUST NOT show the quoted message's parent. Activating the bar MUST open that parent's message permalink in the same room (`/rooms/:roomId/messages/:parentId`). A message whose `parentId` is empty MUST NOT show a quote bar. A quoted message MUST start an author run: it MUST show the author's face even when the previous visible row has the same author. Announcement thread replies MUST NOT show this quote bar.

#### Scenario: Quote bar shows the clicked parent
- **WHEN** a chat message on screen quotes a message whose body is `bak su bug`
- **THEN** that row shows one quote bar with that author's label and a first-line preview of `bak su bug`, and does not show a second nested quote

#### Scenario: Quote bar opens the parent permalink
- **WHEN** a member activates that quote bar
- **THEN** the panel opens `/rooms/:roomId/messages/:parentId` for that quoted message

#### Scenario: Quoted row is a lead
- **WHEN** two consecutive visible chat rows have the same author and the second row quotes another message
- **THEN** the second row shows a face and a quote bar

#### Scenario: Unquoted row has no bar
- **WHEN** a confirmed chat message has empty `parentId`
- **THEN** that row has no quote bar

### Requirement: Edited messages show an edited label
A confirmed message whose `editedAt` is not null MUST show a small label in the active locale after its body (and after a non-empty announcement-root body, or after the title when the root body is empty). The label MUST NOT replace the time label. A message whose `editedAt` is null MUST NOT show that label. After a successful patch, the row on screen MUST show the new body and the label without requiring a reload.

#### Scenario: Patched chat row shows the label
- **WHEN** a chat message on screen has a non-null `editedAt`
- **THEN** a small edited label appears after that body and the original time label remains

#### Scenario: Unpatched row has no label
- **WHEN** a confirmed message has null `editedAt`
- **THEN** no edited label appears on that row

### Requirement: Chat private and group edit uses the room composer
In a `CHAT`, `PRIVATE`, or `GROUP` room that is not archived, activating edit on a confirmed own message MUST use the stream composer at the bottom of the page. While that composer is in edit mode the member MUST NOT send a new chat body from it. Changing the room, signing out, or reloading MUST leave edit mode without sending a patch and MUST NOT keep the unsaved edit text. The list composer at the top of a thread room MUST remain the new-thread form and MUST NOT become the edit composer.

#### Scenario: Pencil fills the bottom composer
- **WHEN** a member activates edit on their chat message
- **THEN** the bottom composer enters edit mode for that message and a new body cannot be sent until that mode ends

#### Scenario: Room change drops the unsaved edit
- **WHEN** a member is editing a chat message and then opens another room
- **THEN** no patch is sent and the previous room's composer is not in edit mode

### Requirement: Thread root and reply edit uses the thread card
In a non-archived `ANNOUNCEMENT` room, activating edit on a thread root or on a reply MUST open the composer inside that thread's card, not the list-level new-thread form. Editing a root MUST show title and body fields in that card. Editing a reply MUST show the body-only composer in that card. The card MUST have at most one edit mode; starting a root edit while a reply is being edited, or the reverse, MUST replace that mode and stash the previous new-reply draft. The list-level new-thread card MUST stay independent of in-card edit mode.

#### Scenario: Root edit opens in the card
- **WHEN** a member activates edit on a thread they authored
- **THEN** that card shows an edit composer with the stored title and body, and the list-level new-thread form is not that composer

#### Scenario: Reply edit opens in the card
- **WHEN** a member activates edit on their reply
- **THEN** that card's composer enters edit mode for that reply body

#### Scenario: One edit per card
- **WHEN** a member is editing a reply in a card and then activates edit on that card's root
- **THEN** the card shows the root edit composer and is no longer editing the reply

### Requirement: Direct section launches searchable private chats
The signed-in directory MUST always render a `Direct` section, including when the caller has no visible direct rooms. The section heading MUST provide an accessible add control. Activating it MUST open a keyboard-accessible surface whose search input is distinct from the global directory filter and which offers a New group action. The panel MUST NOT call the API while the trimmed value has fewer than two characters. For a valid value it MUST call `GET /people?search=<value>`, show a pending state, and render the returned users with enough identity context to distinguish equal names. It MUST render a no-results state for an empty result and a retryable localized error state for a failed search. Stale or out-of-order responses MUST NOT replace results for the current value.

Selecting a search result MUST call `PUT /rooms/private/:userId`, because the idempotent open operation owns room creation and caller visibility restoration. While that request is pending, duplicate selection MUST be prevented. On success, the panel MUST use the returned room id to navigate through the standard room route, close the search surface, close the narrow-screen directory drawer, and provide localized success feedback. On failure, it MUST remain on the search surface, normalize the API error, and provide localized error feedback that permits retry. The panel MUST NOT create a `/dm` draft route or a peer-keyed outbox.

Visible direct-room rows MUST follow the server-provided latest-activity order, MUST keep existing unread presentation and controls, and MUST open through the same standard room route. Drafts and sends after selection MUST use the existing room-id-keyed outbox, including reload, retry, and send-failure behavior.

#### Scenario: Empty Direct section still offers a launcher
- **WHEN** the caller has no visible direct rooms
- **THEN** the directory still shows the `Direct` heading and its add control

#### Scenario: Short value stays local
- **WHEN** the caller enters a trimmed search value shorter than two characters
- **THEN** the panel shows search guidance and sends no people search request

#### Scenario: Search returns existing and new conversations
- **WHEN** the caller enters `ada` and two users match, one with an existing private room and one without
- **THEN** the panel calls `GET /people?search=ada`, renders both users, and no room changes until one is selected

#### Scenario: Existing hidden room is selected
- **WHEN** the caller selects a user whose private room is hidden for the caller
- **THEN** the panel calls the open endpoint, navigates to the returned standard room route, and the caller sees the restored room

#### Scenario: User without a room is selected
- **WHEN** the caller selects a user with whom no private room exists
- **THEN** the panel calls the open endpoint and navigates to the newly created room while the untouched peer continues not to see the empty room

#### Scenario: Narrow-screen selection closes directory
- **WHEN** a user is selected while the directory is presented as the narrow-screen drawer
- **THEN** successful navigation closes both the search surface and the directory drawer

#### Scenario: Search response arrives out of order
- **WHEN** a response for an older search value arrives after the current search response
- **THEN** the panel retains the current value's pending or result state

#### Scenario: Open fails and can be retried
- **WHEN** the room-open request fails
- **THEN** the panel stays in the search surface, reports the normalized localized error, and permits another selection attempt

#### Scenario: Private room uses existing outbox
- **WHEN** the caller drafts or sends after navigating to a selected private room
- **THEN** the draft and pending message are keyed by the returned room id and follow existing outbox behavior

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

#### Scenario: Roster drawer shows status
- **WHEN** the caller opens the roster drawer for a group whose member is publicly `BUSY`
- **THEN** that member's row shows the compact Busy indicator

### Requirement: Group and thread rooms show a read-only roster drawer
Opening `/rooms/:roomId` for a `GROUP` or `ANNOUNCEMENT` room MUST offer one header control that opens a right-side drawer listing that room's roster from the successful room read. A `GROUP` header MUST keep the stacked faces (at most three) and the member count, and that control MUST activate the drawer. An `ANNOUNCEMENT` header MUST show the member count as that control. Stacked faces MUST use each participant's `avatarUpdatedAt` the same way other room faces do. The drawer MUST list every roster person with an avatar, the name when it is non-blank and the email otherwise, and the compact shared public-status indicator. Each listed person's avatar and label MUST be person-profile hotspots. No row MUST show a room or project role label. The list MUST follow the room payload order. An `ANNOUNCEMENT` drawer MUST NOT offer add, remove, leave, rename, search, or a control that opens a private room. A `GROUP` drawer MUST offer the group management controls defined by the group roster management requirement. Activating a listed person MUST open the person-profile dialog for that person and MUST NOT change the route. Dismissing the drawer MUST close it and MUST NOT change the route. A `CHAT` or `PRIVATE` room MUST NOT show this control or this drawer. An archived `ANNOUNCEMENT` room MUST still offer the drawer. A group the caller has left MUST NOT offer the control or the drawer. The control MUST have an accessible name in the active locale that names the roster. While the viewport is narrower than 1024px, this drawer MUST remain a right-side overlay and MUST NOT replace the left directory drawer.

#### Scenario: Group header opens the drawer
- **WHEN** a participant activates the group header faces or member count
- **THEN** a right-side drawer lists every group participant with avatar, label, and compact public status, and no row shows an owner label

#### Scenario: Thread header shows a count and opens the drawer
- **WHEN** a project member opens an announcement room with five project members and activates the member count
- **THEN** the header shows that count and the right-side drawer lists those five people without a project role label

#### Scenario: Chat and private stay without a roster drawer
- **WHEN** the caller opens a `CHAT` room or a `PRIVATE` room
- **THEN** the header does not offer the roster control and no roster drawer is shown

#### Scenario: Drawer does not manage membership
- **WHEN** the roster drawer of an announcement room is open
- **THEN** it has no add, remove, leave, or rename control and activating a row does not open a private room

#### Scenario: Roster row opens the person dialog
- **WHEN** a member activates a listed person in the roster drawer
- **THEN** the person-profile dialog opens for that person, the roster stays open, and the route is unchanged

#### Scenario: Archived thread still lists members
- **WHEN** the caller opens an archived announcement room
- **THEN** the roster control remains and the drawer lists the current project members

#### Scenario: Narrow viewport keeps both drawers
- **WHEN** the viewport is narrower than 1024px and the caller opens the roster drawer
- **THEN** the roster is a right-side overlay and the directory still opens only from the existing left-edge control

### Requirement: Shell identity controls are person-profile hotspots
The following controls MUST be person-profile hotspots and MUST follow the person-profile hover and activation rules: the lead avatar and author label on a chat, private, or group message; the avatar and author label on a thread root and on a thread reply, including on the isolated thread screen; the face on a visible Direct row; the face and title on a `PRIVATE` room header; the face and label on each roster-drawer row; the face on a Spotlight people row. Activating a Direct row outside its face MUST still open that private room. Activating a Spotlight people row outside its face MUST still open or reuse that private room and close the dialog. Activating a Direct face or a Spotlight people face MUST stop the parent row from opening the room. Group header stacked faces MUST remain the roster control and MUST NOT be person-profile hotspots. Workspace room rows MUST NOT be person-profile hotspots.

#### Scenario: Chat author opens the person dialog
- **WHEN** a member activates a lead-row author name in a chat room
- **THEN** the person-profile dialog opens for that author and the room route is unchanged

#### Scenario: Direct face does not steal the row
- **WHEN** a member activates the face on a Direct row
- **THEN** the person-profile dialog opens for that peer and the panel does not navigate to the private room

#### Scenario: Direct row still opens the room
- **WHEN** a member activates a Direct row outside the face
- **THEN** the panel opens that private room

#### Scenario: Spotlight face does not steal the row
- **WHEN** a member activates the face on a Spotlight people row
- **THEN** the person-profile dialog opens for that person, the Spotlight dialog stays open, and no private-room write starts

#### Scenario: Group stack still opens the roster
- **WHEN** a member activates the stacked faces in a group header
- **THEN** the roster drawer opens and the person-profile dialog does not

### Requirement: Direct section creates a group
The New group action MUST open a dialog with an optional name field (max 120 characters, placeholder derived from the selected people) and a `GET /people` picker with the two-character rule. Selected people MUST show as removable chips. Create MUST be disabled until two people are selected, MUST call `POST /rooms/group`, and MUST stay busy until settled. Success MUST navigate to the group with localized success; failure MUST show `errors.<code>` in the dialog.

#### Scenario: Create an unnamed group
- **WHEN** the caller selects Bora and Cem, leaves the name blank, and activates Create
- **THEN** the panel sends `userIds` for Bora and Cem without a name and navigates to the returned group

#### Scenario: Create is gated on two people
- **WHEN** only one person is selected
- **THEN** the Create control is disabled

#### Scenario: Create failure stays in the dialog
- **WHEN** group creation fails with `USER_NOT_FOUND`
- **THEN** the dialog stays open and shows the active-locale text for that code

### Requirement: Group roster drawer manages participants and name
A `GROUP` roster drawer MUST offer an add control with a `GET /people` picker excluding current participants, a remove control on every other participant, a leave control on the caller's row, and a clearable name field saved through `PATCH /rooms/:id`. Remove and leave MUST ask for confirmation. Each write MUST stay busy until settled, show localized success, and show failures as `errors.<code>` in the drawer. After leaving, the panel MUST stay on the group in its read-only view.

#### Scenario: Add a participant
- **WHEN** a participant picks Deniz from the add picker
- **THEN** the panel calls `POST /rooms/:id/participants` and the drawer lists Deniz after success

#### Scenario: Leave the group
- **WHEN** the caller confirms leave
- **THEN** the panel calls `DELETE /rooms/:id/participants/<caller id>`, the route stays on the group, the view becomes read-only, and the group stays in Direct

#### Scenario: Clear the name
- **WHEN** a participant clears the name field and saves
- **THEN** the panel sends `{ "name": null }` and the header shows the derived name

### Requirement: A left group opens read-only
A group whose `leftAt` is set MUST show its history with no composer, edit or reply control, roster control, mute control, or plugin header action. Its Direct row MUST keep the group name and icon, show no unread badge, and carry no "left" label.

#### Scenario: Opening a left group
- **WHEN** the caller opens a group they have left
- **THEN** the stream shows the retained messages, ending with their departure, and no composer or room controls

#### Scenario: Row has no left label
- **WHEN** Direct lists a left group that is not archived
- **THEN** the row shows the name and group icon with no badge and no label about leaving

### Requirement: Open group follows membership changes
When a `directory.changed` event arrives, the panel MUST refetch the active room read. If the open group's `leftAt` changes, the panel MUST reload its messages. When `leftAt` becomes set it MUST switch to the read-only view and end the live subscription; when it is cleared it MUST restore the composer and subscribe again.

#### Scenario: Removed while viewing
- **WHEN** Cem has a group open and another participant removes Cem
- **THEN** Cem's screen turns read-only, shows the removal message, and the group stays in Direct

#### Scenario: Added back while viewing
- **WHEN** Cem has a left group open and is added again
- **THEN** the screen shows the messages posted meanwhile, offers the composer, and receives later messages live

### Requirement: Left groups can be archived from Direct
A left group's Direct row MUST offer an archive control, or a restore control when it is archived, calling `PATCH /rooms/:id/hidden`. Active groups and private rooms MUST NOT offer either. The write MUST stay busy until settled, show localized success, and show failures as `errors.<code>` in the page flow. The header of an archived group MUST show the archived tag.

#### Scenario: Archive a left group
- **WHEN** the caller activates archive on a left group while the archive control is off
- **THEN** the panel sends `hidden` true and the row leaves Direct

#### Scenario: Restore from the archive view
- **WHEN** the archive control is on and the caller activates restore on an archived group
- **THEN** the panel sends `hidden` false and the row is shown as an unarchived left group

#### Scenario: Archived group header
- **WHEN** the caller opens an archived group
- **THEN** the room header shows the archived tag

#### Scenario: Active group has no archive control
- **WHEN** Direct lists a group the caller has not left
- **THEN** its row offers no archive control

### Requirement: Mention list labels archived rooms
The panel's mention list MUST load room labels from a directory that includes hidden groups, so a mention from an archived group still shows its room label.

#### Scenario: Mention from an archived group
- **WHEN** the caller has a mention from a group they later left and archived
- **THEN** that mention row shows the group's retained name

### Requirement: Shell shows a directory, a content frame, and no top bar
A signed-in user in the application shell MUST see a left column and a content frame on the right with no top bar. The left column MUST show the activity rail at its leading edge and the side bar beside it. The side bar MUST show, from top to bottom, a masthead with the application name and the search trigger, the active view's header and body, the call banner when a call is active, and the footer with the account trigger. Mentions and notifications MUST be reached through the rail and MUST NOT have a control in the masthead or the footer. Theme and locale controls MUST sit in the account menu. Sign-in, registration, and join screens MUST stay outside this shell.

#### Scenario: The mention control sits before search
- **WHEN** a signed-in user views the application shell
- **THEN** the masthead shows the application name and the search trigger, and shows no archive, mention, or notification control

#### Scenario: Auth screens stay outside the shell
- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the directory, the activity rail, the content frame, or the search dialog

#### Scenario: Account menu leaves the top bar
- **WHEN** a signed-in user views the application shell
- **THEN** the shell shows no top bar, mentions and notifications are items on the activity rail, and the account trigger is the only control in the directory footer

### Requirement: Shell search opens one centered dialog
Activating the search trigger in the side bar masthead, or pressing Command or Control with K while focus is not in an editable field, MUST open one centered dialog with one text field. Escape, activating the search trigger again, Command or Control with K (even from the dialog's field), or dismissing the dialog MUST close it. The search trigger MUST stay in the masthead whichever view is active.

#### Scenario: Search opens from the directory toolbar
- **WHEN** a signed-in user activates the search trigger in the side bar masthead
- **THEN** a centered dialog with one text field opens and the shell shows no top bar

#### Scenario: Search is available from every view
- **WHEN** a signed-in user has Notifications active and activates the search trigger
- **THEN** the search dialog opens and Notifications stays active

#### Scenario: Shortcut opens the dialog outside an editable field
- **WHEN** a signed-in user presses Command or Control together with K while focus is not in an editable field
- **THEN** the search dialog opens

#### Scenario: Shortcut ignores an editable field
- **WHEN** a signed-in user presses Command or Control together with K while focus is in an editable field and the search dialog is closed
- **THEN** the search dialog stays closed

#### Scenario: Shortcut closes an open dialog
- **WHEN** the search dialog is open and the user presses Command or Control together with K
- **THEN** the dialog closes

### Requirement: Shell search lists grouped results from three characters
Below 3 trimmed characters the dialog MUST NOT filter the directory, change the route, send a search request, or list results. From 3 characters it MUST request `GET /search` and show people, rooms, messages, and files as separate groups in that order, with keyboard navigation and independent per-group load more. A room result with `archivedAt` MUST show an archive icon.

#### Scenario: Search does nothing
- **WHEN** a signed-in user types into the search dialog's text field and the trimmed query is shorter than 3 characters
- **THEN** the directory stays unchanged, the route stays unchanged, no search request is sent, and the dialog lists no people, room, message, or file hits

#### Scenario: Grouped Spotlight results
- **WHEN** a signed-in user enters a trimmed query of at least 3 characters in the search dialog
- **THEN** the dialog requests `GET /search` and renders related people, rooms, messages, and files in separate groups in that order

#### Scenario: People load more in dialog
- **WHEN** the People group has a non-null `nextCursor` and the user requests more people
- **THEN** the dialog calls `GET /search` with that people cursor and appends new people items without resetting the Rooms, Messages, or Files groups

#### Scenario: Rooms load more in dialog
- **WHEN** the Rooms group has a non-null `nextCursor` and the user requests more rooms
- **THEN** the dialog calls `GET /search` with that rooms cursor and appends new room items without resetting the People, Messages, or Files groups

#### Scenario: Messages load more in dialog
- **WHEN** the Messages group has a non-null `nextCursor` and the user requests more messages
- **THEN** the dialog calls `GET /search` with that messages cursor and appends new message items without resetting the People, Rooms, or Files groups

#### Scenario: Files load more in dialog
- **WHEN** the Files group has a non-null `nextCursor` and the user requests more files
- **THEN** the dialog calls `GET /search` with that files cursor and appends new file items without resetting the People, Rooms, or Messages groups

#### Scenario: Archived room shows an archive icon
- **WHEN** a room result has a non-null `archivedAt`
- **THEN** that row shows an archive icon

### Requirement: Selecting a search result navigates without unhiding groups
Selecting a result MUST close the dialog and navigate. A person with `privateRoomId` MUST open `/rooms/:privateRoomId` at once while the private-room open restores it in the background; otherwise the open MUST finish first. A room MUST open `/rooms/:roomId` and MUST NOT call the hidden endpoint. A message or file MUST open `/rooms/:roomId/messages/:messageId`.

#### Scenario: Select person opens private room
- **WHEN** the user selects a person result
- **THEN** the shell navigates to that private room and closes the dialog, immediately when `privateRoomId` is set and after the existing private-room open when it is null

#### Scenario: Select person with existing private room navigates immediately
- **WHEN** the user selects a person result whose `privateRoomId` is set
- **THEN** the dialog closes, the shell navigates to `/rooms/:privateRoomId` without waiting for another search request, and the existing private-room open runs in the background

#### Scenario: Select person without a private room waits to open
- **WHEN** the user selects a person result whose `privateRoomId` is null
- **THEN** the shell opens or reuses the private room via the existing private-room operation, navigates to that room, and closes the dialog

#### Scenario: Select room opens the room
- **WHEN** the user selects a room result
- **THEN** the shell navigates to `/rooms/:roomId` and closes the dialog

#### Scenario: Archived group stays archived
- **WHEN** the user selects an archived group from search
- **THEN** the group opens, no hidden request is sent, and it stays archived

#### Scenario: Select message opens permalink
- **WHEN** the user selects a message result
- **THEN** the shell navigates to `/rooms/:roomId/messages/:messageId` and closes the dialog

#### Scenario: Select file opens the owning message
- **WHEN** the user selects a file result
- **THEN** the shell navigates to `/rooms/:roomId/messages/:messageId` for that file's room and `messageId` and closes the dialog

### Requirement: Search file rows name their room
A file result row MUST use `originalName` as its title and show the room name on the second line, followed by `preview` when it is non-empty. A file row MUST NOT show a presence indicator.

#### Scenario: File row shows the name, room, and preview
- **WHEN** Spotlight lists a file whose `preview` is non-empty
- **THEN** that row's title is `originalName` and its second line shows the room name and that preview, with no presence indicator

#### Scenario: File row with an empty preview shows the room name
- **WHEN** Spotlight lists a file whose `preview` is empty
- **THEN** that row's title is `originalName` and its second line shows the room name

### Requirement: An activity rail switches the side bar view
The left column MUST show a fixed-width activity rail at its leading edge with three items in this order: Directory, Mentions, Notifications. Each item MUST show an icon, an accessible name and a tooltip in the active locale. Exactly one item MUST be active and MUST show a selected state. The side bar MUST show only the active item's view. Activating an item MUST NOT change the route and MUST NOT send a write request. The rail MUST show the application logo above those items; the logo is decorative and MUST NOT be a rail item or take focus.

#### Scenario: Choosing Mentions shows the mention list
- **WHEN** a signed-in user activates the Mentions item while Directory is active
- **THEN** the Mentions item shows the selected state, the side bar shows the mention list instead of the tree, and the route does not change

#### Scenario: Rail items are named
- **WHEN** a signed-in user hovers the Notifications item with the active locale set to Turkish
- **THEN** the item shows a Turkish tooltip, and its accessible name is the same Turkish label

### Requirement: The side bar does not collapse
Activating the item that is already active MUST leave it active and MUST leave its view in the side bar. The rail MUST NOT offer a control that hides the side bar.

#### Scenario: Activating the active item keeps the view
- **WHEN** a signed-in user activates the Directory item while Directory is active
- **THEN** Directory stays active and the side bar still shows the tree

### Requirement: The rail works from the keyboard
The rail MUST expose its items as a tab list whose items report their selected state. Up Arrow and Down Arrow MUST move focus to the previous and next item and MUST wrap at the ends. Moving focus MUST NOT switch views. Enter or Space MUST activate the focused item. Only the active item MUST be in the page tab order.

#### Scenario: Arrow keys move focus without switching
- **WHEN** focus is on the Directory item and the user presses Down Arrow
- **THEN** focus moves to the Mentions item and Directory stays active

#### Scenario: Enter switches the view
- **WHEN** focus is on the Notifications item and the user presses Enter
- **THEN** Notifications becomes active and the side bar shows the notification view

#### Scenario: Focus wraps at the end
- **WHEN** focus is on the Notifications item and the user presses Down Arrow
- **THEN** focus moves to the Directory item

### Requirement: The side bar remembers the chosen view on the device
The panel MUST store the active view in browser storage whenever the user switches views, and MUST restore it when the shell next opens on that device. When no stored view exists, or the stored value names no current view, Directory MUST be active. The choice MUST NOT be sent to the server.

#### Scenario: Reload restores Mentions
- **WHEN** a signed-in user switches to Mentions and reloads the page
- **THEN** the shell opens with Mentions active

#### Scenario: First visit opens Directory
- **WHEN** a signed-in user opens the shell on a device with no stored view
- **THEN** Directory is active

#### Scenario: An unknown stored view falls back
- **WHEN** browser storage names a view that the rail does not offer
- **THEN** Directory is active

### Requirement: Each view has a pinned header
Each view MUST show a header with its title in the active locale above a scrolling body. The header MUST stay visible while the body scrolls. A view's actions MUST sit at the trailing side of its own header. The Mentions and Notifications headers MUST NOT show the archive control.

#### Scenario: The Directory header stays while the tree scrolls
- **WHEN** a signed-in user scrolls the directory tree
- **THEN** the Directory header with its title and archive control remains visible

#### Scenario: Mentions has its own header
- **WHEN** a signed-in user activates the Mentions item
- **THEN** the side bar shows a Mentions title in the active locale and no archive control

### Requirement: Switching views keeps the directory state
Switching away from Directory and back MUST keep the expanded projects and workspaces, the archive control's pressed state, and any project's active edit mode as they were. Switching views MUST NOT reload the directory.

#### Scenario: Expanded branches survive a switch
- **WHEN** a signed-in user expands a workspace, switches to Mentions, and switches back to Directory
- **THEN** that workspace is still expanded

#### Scenario: Revealed archived rooms survive a switch
- **WHEN** a signed-in user presses the archive control, switches to Notifications, and switches back to Directory
- **THEN** the archive control is still pressed and archived rooms are still shown
