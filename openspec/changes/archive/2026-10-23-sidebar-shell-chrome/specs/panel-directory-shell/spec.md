# Spec Delta

## MODIFIED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory and a content frame on the right. The shell MUST NOT render a top bar. The directory toolbar MUST show a search control as an icon beside the archive control. Activating that icon, or pressing Command or Control together with K while focus is not in an editable field, MUST open one dialog centered on the shell. The dialog MUST contain one text field. Text typed into that field MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a request. The dialog MUST NOT list results. Pressing Escape, activating the search control again, pressing Command or Control together with K, or dismissing the dialog MUST close it. When the dialog is already open, Command or Control together with K MUST close it even if focus is in the dialog's text field. Sign-in, registration, and join screens MUST stay outside this shell and MUST NOT show the search control or the dialog. The notification control MUST sit in the directory footer, at the trailing side of the account trigger. The theme control and the locale control for a signed-in user MUST sit in the account menu.

#### Scenario: Search does nothing

- **WHEN** a signed-in user types into the search dialog's text field
- **THEN** the directory stays unchanged, the route stays unchanged, and no search request is sent

#### Scenario: Search opens from the directory toolbar

- **WHEN** a signed-in user activates the search icon in the directory toolbar
- **THEN** a centered dialog with one text field opens and the shell shows no top bar

#### Scenario: Shortcut opens the dialog outside an editable field

- **WHEN** a signed-in user presses Command or Control together with K while focus is not in an editable field
- **THEN** the search dialog opens

#### Scenario: Shortcut ignores an editable field

- **WHEN** a signed-in user presses Command or Control together with K while focus is in an editable field and the search dialog is closed
- **THEN** the search dialog stays closed

#### Scenario: Shortcut closes an open dialog

- **WHEN** the search dialog is open and the user presses Command or Control together with K
- **THEN** the dialog closes

#### Scenario: Auth screens stay outside the shell

- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the directory, the content frame, or the search dialog

#### Scenario: Account menu leaves the top bar

- **WHEN** a signed-in user views the application shell
- **THEN** the shell shows no top bar, the search icon is in the directory toolbar, and the account trigger and the notification control are in the directory footer

### Requirement: Narrow viewport keeps the directory in a drawer

When the viewport is narrower than 1024px, the directory column MUST be hidden and MUST open from a single control at the leading edge of the content frame as a left drawer. That control MUST be the only shell control in the content frame and MUST NOT be a bar of search, notification, theme, or locale controls. Selecting a room that opens a route, or a destination from the account menu, MUST close that drawer. Selecting a workspace room while its project's edit mode is active MUST leave the drawer open. When the viewport is at least 1024px, the directory MUST stay visible, the drawer MUST be closed, and the content-frame control MUST be absent. The directory footer MUST be inside the drawer on a narrow viewport and inside the visible column on a wide viewport. Command or Control together with K MUST still open the search dialog while that drawer is closed.

#### Scenario: Narrow screen opens the directory from the top bar

- **WHEN** a signed-in user on a viewport narrower than 1024px uses the directory control at the leading edge of the content frame
- **THEN** the directory opens as a left drawer and the content frame shows no top bar

#### Scenario: Choosing a room closes the drawer

- **WHEN** a signed-in user selects a room from the open drawer
- **THEN** the panel opens that room and the drawer closes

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

## REMOVED Requirements

### Requirement: Directory footer pins icon menus

**Reason**: The pages and admin icon menus are removed. Projects and Users move into the groups of a single account menu.
**Migration**: Open Projects from the work group of the account menu. Open Users from the admin group on an account whose platform role is `ADMIN`. A `USER` does not see this group.

### Requirement: Account icon sits in the directory footer

**Reason**: The round account button that shows only initials becomes a wide trigger that carries an avatar and the visible name. The email, role and sign-out stay in the same menu; navigation and preferences also enter this menu.
**Migration**: Open the account menu from the wide trigger in the directory footer. Sign-out ends the session and returns to the sign-in screen.

## ADDED Requirements

### Requirement: Directory footer pins a categorized account menu

The directory column MUST pin a footer below the scrolling tree. The footer MUST stay visible while the tree scrolls. The footer MUST show one account trigger that fills the footer beside a trailing notification bell. The trigger MUST show an avatar and the signed-in user's name when that name is non-blank, and the email otherwise. A label that does not fit MUST be truncated. When `avatarUpdatedAt` is set, the avatar MUST be a same-origin image from `GET /auth/me/avatar` whose address includes a cache-busting query derived from `avatarUpdatedAt`. When `avatarUpdatedAt` is null, the avatar MUST show initials taken from the name when the name is non-blank, and from the email otherwise. The trigger MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The accessible name MUST be the label the trigger shows.

Activating the trigger MUST open one menu upward. The menu MUST show the same avatar as the trigger beside the signed-in email and the active-locale platform role label, and then these groups with labels in the active locale: an account group containing Profile, a work group containing Projects and Time, and a preferences group containing the theme control and the locale control. When the platform role is `ADMIN`, the menu MUST also show an admin group containing Users between the work group and the preferences group. A signed-in `USER` MUST NOT see the admin group or Users. Sign out MUST appear below the groups, MUST NOT sit inside a group, and MUST span the full width of the menu along its bottom edge.

Profile MUST open `/profile`. Projects MUST open `/projects`. Time MUST open `/time`. Users MUST open `/users`. The current destination MUST show a selected state on its row: Profile on `/profile`; Projects on `/projects`, `/projects/new`, `/projects/:slug`, and `/projects/:slug/members`; Time on `/time`; Users on `/users` and `/users/:id`. No account-menu entry MUST open the panel route. The directory MUST NOT show Dashboard, Projects, Time, or Users as rows under the tree. The footer MUST NOT show a separate pages icon or a separate admin icon.

Changing the theme control or the locale control MUST NOT close the menu and MUST NOT change the route. Choosing sign out MUST end the session, show the active-locale signed-out acknowledgement, and open the login screen.

#### Scenario: Trigger shows the name and initials

- **WHEN** a signed-in user whose name is non-blank and whose `avatarUpdatedAt` is null views the directory footer
- **THEN** the trigger shows that name and initials taken from the name

#### Scenario: Trigger shows the avatar image

- **WHEN** a signed-in user whose `avatarUpdatedAt` is set views the directory footer
- **THEN** the trigger's avatar is a same-origin image from `GET /auth/me/avatar` with a cache-busting query derived from `avatarUpdatedAt`

#### Scenario: Member does not see the admin group

- **WHEN** a signed-in user whose platform role is `USER` opens the account menu
- **THEN** the menu shows Profile, Projects, Time, the theme control, the locale control, and sign out, and it does not show Users

#### Scenario: Admin opens users from the account menu

- **WHEN** a signed-in user whose platform role is `ADMIN` selects Users from the account menu
- **THEN** the panel opens `/users` and the Users row shows a selected state

#### Scenario: Work group opens time

- **WHEN** a signed-in user selects Time from the account menu
- **THEN** the panel opens `/time` and the Time row shows a selected state

#### Scenario: Account group opens profile

- **WHEN** a signed-in user selects Profile from the account menu
- **THEN** the panel opens `/profile`

#### Scenario: Theme change keeps the menu open

- **WHEN** a signed-in user changes the theme control inside the open account menu
- **THEN** the menu stays open and the route stays unchanged

#### Scenario: Sign out returns to login

- **WHEN** a signed-in user chooses sign out from the account menu
- **THEN** the session ends and the panel opens the login screen

#### Scenario: Footer stays put while the tree scrolls

- **WHEN** a signed-in user scrolls the directory tree
- **THEN** the footer remains visible

#### Scenario: Footer has no separate icon menus

- **WHEN** a signed-in user views the directory footer
- **THEN** the footer shows the account trigger and does not show a pages icon or an admin icon
