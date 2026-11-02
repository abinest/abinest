# Spec Delta

## MODIFIED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory and a content frame on the right. The shell MUST NOT render a top bar. The directory toolbar MUST show an archive control at the leading side and, at the trailing side, a mention control immediately before a search control. The mention control MUST be an icon. Activating the search icon, or pressing Command or Control together with K while focus is not in an editable field, MUST open one dialog centered on the shell. The dialog MUST contain one text field. Text typed into that field MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a request. The dialog MUST NOT list results. Pressing Escape, activating the search control again, pressing Command or Control together with K, or dismissing the dialog MUST close it. When the dialog is already open, Command or Control together with K MUST close it even if focus is in the dialog's text field. Sign-in, registration, and join screens MUST stay outside this shell and MUST NOT show the search control, the mention control, or the dialog. The notification control MUST sit in the directory footer, at the trailing side of the account trigger. The theme control and the locale control for a signed-in user MUST sit in the account menu.

#### Scenario: Search does nothing

- **WHEN** a signed-in user types into the search dialog's text field
- **THEN** the directory stays unchanged, the route stays unchanged, and no search request is sent

#### Scenario: Search opens from the directory toolbar

- **WHEN** a signed-in user activates the search icon in the directory toolbar
- **THEN** a centered dialog with one text field opens and the shell shows no top bar

#### Scenario: The mention control sits before search

- **WHEN** a signed-in user views the application shell
- **THEN** the archive control is at the leading side of the directory toolbar and the mention control is immediately before the search icon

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
- **THEN** those screens do not show the directory, the content frame, the mention control, or the search dialog

#### Scenario: Account menu leaves the top bar

- **WHEN** a signed-in user views the application shell
- **THEN** the shell shows no top bar, the mention icon and the search icon are in the directory toolbar, and the account trigger and the notification control are in the directory footer

### Requirement: Narrow viewport keeps the directory in a drawer

When the viewport is narrower than 1024px, the directory column MUST be hidden and MUST open from a single control at the leading edge of the content frame as a left drawer. That control MUST be the only shell control in the content frame and MUST NOT be a bar of search, mention, notification, theme, or locale controls. The mention control MUST sit in the directory toolbar inside that drawer. Selecting a room that opens a route, activating a mention row that opens a route, or selecting a destination from the account menu, MUST close that drawer. Selecting a workspace room while its project's edit mode is active MUST leave the drawer open. When the viewport is at least 1024px, the directory MUST stay visible, the drawer MUST be closed, and the content-frame control MUST be absent. The directory footer MUST be inside the drawer on a narrow viewport and inside the visible column on a wide viewport. Command or Control together with K MUST still open the search dialog while that drawer is closed.

#### Scenario: Narrow screen opens the directory from the top bar

- **WHEN** a signed-in user on a viewport narrower than 1024px uses the directory control at the leading edge of the content frame
- **THEN** the directory opens as a left drawer and the content frame shows no top bar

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
