# panel-directory-shell Specification

## Purpose

Giriş yapmış kullanıcının proje, workspace ve oda dizinini sol sütunda görmesini, sağdaki ortak içerik çerçevesinde mevcut sayfaları ve oda türüne göre mesaj ekranını açmasını tanımlar.

## Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory, a search field in the top bar, and a content frame on the right. The search field MUST be visible. Text typed into it MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a request. Sign-in, registration, and join screens MUST stay outside this shell. Locale, theme, notification, and user controls MUST remain in the top bar.

#### Scenario: Search does nothing

- **WHEN** a signed-in user types into the top search field
- **THEN** the directory stays unchanged, the route stays unchanged, and no search request is sent

#### Scenario: Auth screens stay outside the shell

- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the directory or the content frame

### Requirement: Directory lists the caller's visible tree

The directory MUST load `GET /directory` for the signed-in user. It MUST show each project, that project's workspaces, and those workspaces' `ANNOUNCEMENT` and `CHAT` rooms. An empty workspace MUST still appear under its project. It MUST show each visible `PRIVATE` room by the other participant's name, and each visible `GROUP` room by its name. A `PRIVATE` or `GROUP` room whose `hiddenAt` is set MUST NOT appear. A `PRIVATE` room MUST NOT use a room name as its label. While the directory read is pending, the directory MUST show in-column pending text. When the read fails, the directory MUST show the active-locale message for that error code and MUST NOT present an empty tree as success.

#### Scenario: Member sees a project branch and a direct room

- **WHEN** a signed-in member belongs to a project that has a workspace with one chat room and also participates in one visible private room
- **THEN** the directory shows that project, that workspace, that chat room, and the private room labeled with the other participant's name

#### Scenario: Hidden room is omitted

- **WHEN** a private or group room in the directory response has `hiddenAt` set
- **THEN** that room does not appear in the directory

#### Scenario: Directory failure stays in the column

- **WHEN** the directory read fails
- **THEN** the directory shows the active-locale message for that error code

### Requirement: Project and workspace rows only toggle their branch

Selecting a project row MUST expand or collapse that project's workspaces and MUST NOT change the route. Selecting a workspace row MUST expand or collapse that workspace's rooms and MUST NOT change the route. A project row and a workspace row MUST show a prefix icon for the collapsed state and a different prefix icon for the expanded state. Selecting an `ANNOUNCEMENT`, `CHAT`, `PRIVATE`, or `GROUP` room row MUST open `/rooms/:roomId` for that room.

#### Scenario: Project row does not navigate

- **WHEN** a signed-in user selects a project row
- **THEN** that project's branch toggles and the route stays unchanged

#### Scenario: Room row opens the room

- **WHEN** a signed-in user selects a chat, thread, private, or group room row
- **THEN** the panel opens `/rooms/:roomId` for that room

### Requirement: Existing destinations stay under the directory

The directory column MUST show Dashboard, Projects, and Time to every signed-in user, under the tree. Those entries MUST open `/`, `/projects`, and `/time`. The column MUST show Users only when the signed-in platform role is `ADMIN`, and that entry MUST open `/users`. A signed-in `USER` MUST NOT see the Users entry.

#### Scenario: Member can still open time

- **WHEN** a signed-in user selects Time under the directory
- **THEN** the panel opens `/time`

#### Scenario: Non-admin does not see users

- **WHEN** a signed-in user whose platform role is `USER` views the directory column
- **THEN** the Users entry is absent

### Requirement: Narrow viewport keeps the directory in a drawer

When the viewport is narrower than 1024px, the directory column MUST be hidden and MUST open from a control in the top bar as a left drawer. Selecting a room or an existing destination MUST close that drawer. When the viewport is at least 1024px, the directory MUST stay visible and the drawer MUST be closed.

#### Scenario: Narrow screen opens the directory from the top bar

- **WHEN** a signed-in user on a viewport narrower than 1024px uses the top-bar directory control
- **THEN** the directory opens as a left drawer

#### Scenario: Choosing a room closes the drawer

- **WHEN** a signed-in user selects a room from the open drawer
- **THEN** the panel opens that room and the drawer closes

### Requirement: Each route owns its page layout

The authenticated shell MUST render the active route inside `NLayoutContent`. That route MUST render its own title, its description when the screen has one, and its leading actions when the screen has them. The shell MUST NOT move those actions into a shared frame. Dashboard, project, time, user, and room screens MUST follow this.

#### Scenario: Dashboard title sits on the dashboard

- **WHEN** a signed-in user opens the dashboard
- **THEN** the dashboard shows its title and welcome description

#### Scenario: Project detail keeps its leading links

- **WHEN** a signed-in user opens a project
- **THEN** the project screen shows its title and the leading links that screen already had

### Requirement: Project admins add a workspace or a room from the directory

A project row whose membership role is `ADMIN` MUST show a separate control that creates a workspace on that project from a name. A workspace row in that project MUST show a separate control that creates a room on that workspace from a name and a kind of `ANNOUNCEMENT` or `CHAT`. The panel MUST label `ANNOUNCEMENT` as a thread. Those controls MUST NOT toggle the branch. A `MEMBER` MUST NOT see them. The control MUST stay busy until the write settles. On failure, the form MUST show the active-locale message for that error code. On success, the directory MUST include the new row and the panel MUST show a short-lived acknowledgement that names the create.

#### Scenario: Admin adds a workspace

- **WHEN** a project admin submits a workspace name from that project's directory row
- **THEN** the directory shows the new workspace and the route stays unchanged

#### Scenario: Member does not see the add control

- **WHEN** a project member views that project in the directory
- **THEN** the project and workspace rows have no add control

### Requirement: Chat, private, and group rooms share one stream

Opening `/rooms/:roomId` for a `CHAT`, `PRIVATE`, or `GROUP` room MUST show that room's messages as one stream. The page title MUST be the room name for `CHAT` and `GROUP`, and the other participant's name for `PRIVATE`. Messages on screen MUST read oldest at the top and newest at the bottom. The first view MUST show the newest page. When more older messages exist, the user MUST be able to load them, and those messages MUST appear above the messages already shown. Each message MUST show its author label, a time label, and its body. The author label MUST be the author's name when present, and the author's email otherwise. The first message in a run from the same author MUST show one inert avatar. Later messages in that run MUST NOT repeat the avatar. The stream MUST fill the remaining page height, and the composer MUST stay at the bottom of the page. The message field and the send control MUST sit on one row and MUST align with each other vertically. The composer MUST accept only a body. It MUST NOT offer a title. A blank body MUST NOT be sent. Submitting a valid body MUST show that body at the bottom of the stream before the write settles and MUST leave the composer empty and editable. The send control MUST NOT show a busy state for that send and MUST stay able to submit another valid body. A draft typed after the submit MUST remain when that send settles. When the write succeeds, the server message MUST appear once at the bottom of the stream. The panel MUST NOT show a short-lived acknowledgement for that send. A failed send MUST keep the outgoing row in the stream with the active-locale error code and a retry control, and MUST NOT show that error in the composer. A room the caller cannot see MUST show the active-locale message for `ROOM_NOT_FOUND` on that screen and MUST NOT show a composer.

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

- **WHEN** a project member submits an empty body
- **THEN** the panel does not send a message

#### Scenario: Missing room stays on the screen

- **WHEN** a signed-in user opens a room they cannot see
- **THEN** the screen shows the active-locale message for `ROOM_NOT_FOUND` and no composer

### Requirement: Thread room lists threads and replies in place

Opening `/rooms/:roomId` for an `ANNOUNCEMENT` room MUST list that room's threads, newest first, each in its own separated block. The panel MUST call this room a thread room. Each thread MUST show its author, an inert avatar, and a time label above its title, and MUST show its body when the body is non-empty. A horizontal rule MUST separate that root from its replies. Each reply MUST show an inert avatar, its author label, a time label, and its body. Selecting a thread MUST NOT open another route. The post form MUST start closed behind a control that opens it inside a card, and that card MUST be closable from its top-right corner. A blank title MUST NOT be sent. Submitting a valid thread MUST show that thread above the confirmed threads before the write settles and MUST close the post form at submit. Each thread MUST show its three latest replies, with the newest at the bottom. When older replies exist, a control above those three MUST reveal the older replies above them. A horizontal rule on the thread MUST offer a reply control that opens a body-only composer. Submitting a valid reply MUST show that reply among the thread's replies before the write settles and MUST clear only that reply body. The thread post control and the reply control MUST NOT show a busy state for that send. The panel MUST NOT show a short-lived acknowledgement for either send. A failed thread or reply MUST keep its outgoing row, with the active-locale error code and a retry control, and MUST NOT show that error in the composer.

#### Scenario: Thread list separates roots

- **WHEN** a project member opens a thread room that has two threads
- **THEN** the screen shows the two threads, newest first, as separate blocks, and stays on `/rooms/:roomId`

#### Scenario: Older replies open above the latest

- **WHEN** a project member opens a thread that has more than three replies and chooses to show all
- **THEN** the three latest replies stay visible and the older replies appear above them, and the route stays unchanged

#### Scenario: Member posts a root

- **WHEN** a project member opens the post control and submits a title and an optional body
- **THEN** the new thread appears above the confirmed threads before the write settles, the post form closes, and the post control is not busy

#### Scenario: Member sends a reply

- **WHEN** a project member submits a non-blank reply on a thread
- **THEN** the reply appears among that thread's replies before the write settles, the reply field is empty and editable, and the reply control is not busy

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
