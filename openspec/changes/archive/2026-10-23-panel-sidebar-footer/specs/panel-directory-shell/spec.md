# Spec Delta

## MODIFIED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory, a search field in the top bar, and a content frame on the right. The search field MUST be visible. Text typed into it MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a request. Sign-in, registration, and join screens MUST stay outside this shell. Locale, theme, and notification controls MUST remain in the top bar. The account menu MUST NOT appear in the top bar.

#### Scenario: Search does nothing

- **WHEN** a signed-in user types into the top search field
- **THEN** the directory stays unchanged, the route stays unchanged, and no search request is sent

#### Scenario: Auth screens stay outside the shell

- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the directory or the content frame

#### Scenario: Account menu leaves the top bar

- **WHEN** a signed-in user views the application shell
- **THEN** the top bar shows the locale, theme, and notification controls and does not show the account menu

### Requirement: Narrow viewport keeps the directory in a drawer

When the viewport is narrower than 1024px, the directory column MUST be hidden and MUST open from a control in the top bar as a left drawer. Selecting a room that opens a route, or a destination from the directory footer, MUST close that drawer. Selecting a workspace room while its project's edit mode is active MUST leave the drawer open. When the viewport is at least 1024px, the directory MUST stay visible and the drawer MUST be closed. The directory footer MUST be inside the drawer on a narrow viewport and inside the visible column on a wide viewport.

#### Scenario: Narrow screen opens the directory from the top bar

- **WHEN** a signed-in user on a viewport narrower than 1024px uses the top-bar directory control
- **THEN** the directory opens as a left drawer

#### Scenario: Choosing a room closes the drawer

- **WHEN** a signed-in user selects a room from the open drawer
- **THEN** the panel opens that room and the drawer closes

#### Scenario: Choosing a footer destination closes the drawer

- **WHEN** a signed-in user selects Projects, Time, or Users from the directory footer in the open drawer
- **THEN** the panel opens that destination and the drawer closes

#### Scenario: Edit mode keeps the drawer open

- **WHEN** a project admin selects a workspace room in the open drawer while that project's edit mode is active
- **THEN** the drawer stays open and the route stays unchanged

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

## REMOVED Requirements

### Requirement: Existing destinations stay under the directory

**Reason**: Panel, Projects, Time, and Users no longer sit as text rows under the tree. Projects and Time move into one footer menu, and Users moves into a separate admin footer menu.
**Migration**: Open Projects and Time from the pages menu in the directory footer. Open Users from the admin menu, which remains visible only for platform role `ADMIN`. The panel route stays reachable as `/` and is no longer a directory row.

## ADDED Requirements

### Requirement: Directory footer pins icon menus

The directory column MUST pin a footer below the scrolling tree. The footer MUST stay visible while the tree scrolls. The footer MUST show, from the leading edge, a pages icon and then the account icon at the trailing edge. When the signed-in platform role is `ADMIN`, the footer MUST show an admin icon between the pages icon and the account icon. A signed-in `USER` MUST NOT see the admin icon. Each control MUST be icon-only and MUST have an accessible name in the active locale. The pages menu MUST list Projects and Time and MUST open `/projects` and `/time`. The admin menu MUST list Users and MUST open `/users`. Menus MUST open upward. Opening one footer menu MUST close another open footer menu. The pages icon MUST show a selected state on `/projects`, `/projects/new`, `/projects/:slug`, `/projects/:slug/members`, and `/time`. The admin icon MUST show a selected state on `/users` and `/users/:id`. No footer control MUST open the panel route. The directory MUST NOT show Dashboard, Projects, Time, or Users as rows under the tree.

#### Scenario: Member opens time from the pages menu

- **WHEN** a signed-in user selects Time from the pages menu
- **THEN** the panel opens `/time` and the pages icon shows a selected state

#### Scenario: Non-admin does not see the admin icon

- **WHEN** a signed-in user whose platform role is `USER` views the directory column
- **THEN** the admin icon is absent and Users is not offered

#### Scenario: Admin opens users from the admin menu

- **WHEN** a signed-in user whose platform role is `ADMIN` selects Users from the admin menu
- **THEN** the panel opens `/users` and the admin icon shows a selected state

#### Scenario: Footer stays put while the tree scrolls

- **WHEN** a signed-in user scrolls the directory tree
- **THEN** the footer remains visible

### Requirement: Account icon sits in the directory footer

The account control MUST show initials taken from the signed-in user's name when the name is non-blank, and from the email otherwise. The accessible name MUST be that name when it is non-blank, and the email otherwise. The account menu MUST open upward and MUST show the active-locale signed-in line for the email, the active-locale label of the platform role, and sign out. Choosing sign out MUST end the session, show the active-locale signed-out acknowledgement, and open the login screen.

#### Scenario: Account menu shows the email and the role

- **WHEN** a signed-in user opens the account icon
- **THEN** the menu shows the signed-in line for that email, the platform role label, and sign out

#### Scenario: Sign out returns to login

- **WHEN** a signed-in user chooses sign out from the account menu
- **THEN** the session ends and the panel opens the login screen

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

When the panel route's directory read succeeds and no active workspace room exists, the content frame MUST show a setup guide in the active locale and MUST NOT show a welcome card. The guide MUST offer one current step. When the directory has no project, that step MUST be a project form with a name and an optional description, for every signed-in user. A successful project create MUST stay on the panel route, include the new project in the directory, and advance the guide to the workspace step for that project. It MUST NOT open the project screen. When the caller is membership `ADMIN` of a project in the directory, the guide MUST target the first such project in directory order. When that project has no workspace, the step MUST be a workspace name form. A successful workspace create MUST stay on the panel route and advance the guide to the room step for that project's first workspace. When that project has a workspace, the step MUST be a room form with a name and a kind of `CHAT` or `ANNOUNCEMENT`, starting on `CHAT`. A successful room create MUST open `/rooms/:roomId` for the created room. A blank name MUST NOT be sent. Each invalid field MUST show a message in the active locale and MUST NOT send the request. A failed write MUST keep the current step and show the active-locale message for that error code. The submit control MUST stay busy until the write settles. When every project in the directory has membership role `MEMBER` for the caller, the guide MUST explain that a project admin has to add the workspace or room and MUST NOT show a write form.

#### Scenario: Empty directory asks for a project

- **WHEN** a signed-in user whose platform role is `USER` opens the panel route and the directory has no project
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
