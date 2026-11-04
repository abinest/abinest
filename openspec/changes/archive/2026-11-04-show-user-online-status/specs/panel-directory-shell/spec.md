# Spec Delta

## ADDED Requirements

### Requirement: Directory and room identity rows show public status
Visible Direct rows MUST show the other participant's public status with the compact shared indicator. A `PRIVATE` room header MUST show that peer's public status with compact indicator and localized text. A `GROUP` room header MUST show public status on each stacked face that represents a participant. The first message, thread-root, and thread-reply avatar in an author run MUST show that author's public status; later messages in the same run MUST NOT repeat it. Private-user search results MUST show each listed user's public status. Workspace room rows MUST NOT show a user presence indicator. The panel MUST watch the user ids currently visible on those surfaces and MUST replace the watch set when the visible set changes.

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

## MODIFIED Requirements

### Requirement: Directory footer pins a categorized account menu

The directory column MUST pin a footer below the scrolling tree. The footer MUST stay visible while the tree scrolls. The footer MUST show one account trigger that fills the footer beside a trailing notification bell. The trigger MUST show an avatar, the shared presence indicator for the caller's raw availability, and the signed-in user's name when that name is non-blank, and the email otherwise. A label that does not fit MUST be truncated. When `avatarUpdatedAt` is set, the avatar MUST be a same-origin image from `GET /auth/me/avatar` whose address includes a cache-busting query derived from `avatarUpdatedAt`. When `avatarUpdatedAt` is null, the avatar MUST show initials taken from the name when the name is non-blank, and from the email otherwise. The trigger MUST NOT fetch avatar bytes into a blob URL and MUST NOT attach an `Authorization` header. The accessible name MUST include the label the trigger shows and the localized availability name.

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

#### Scenario: Footer has no separate icon menus

- **WHEN** a signed-in user views the directory footer
- **THEN** the footer shows the account trigger and does not show a pages icon or an admin icon
