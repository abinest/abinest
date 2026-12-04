# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
