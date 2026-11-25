# panel-directory-shell Delta

## MODIFIED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory and a content frame on the right. The shell MUST NOT render a top bar. The directory toolbar MUST show an archive control at the leading side and, at the trailing side, a mention control immediately before a search control. The mention control MUST be an icon. Activating the search icon, or pressing Command or Control together with K while focus is not in an editable field, MUST open one dialog centered on the shell. The dialog MUST contain one text field. While the trimmed query is shorter than 3 characters, text typed into that field MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a search request, and the dialog MUST NOT list people or message results. When the trimmed query reaches at least 3 characters, the dialog MUST request the grouped `GET /search` response and MUST show related people and messages in separate Spotlight groups with keyboard navigation and independent per-group load more against that same endpoint. Selecting a person result MUST open or reuse the private room through the existing private-room operation and navigate to that room. Selecting a message result MUST navigate to `/rooms/:roomId/messages/:messageId`. Either selection MUST close the dialog. Pressing Escape, activating the search control again, pressing Command or Control together with K, or dismissing the dialog MUST close it. When the dialog is already open, Command or Control together with K MUST close it even if focus is in the dialog's text field. Sign-in, registration, and join screens MUST stay outside this shell and MUST NOT show the search control, the mention control, or the dialog. The notification control MUST sit in the directory footer, at the trailing side of the account trigger. The theme control and the locale control for a signed-in user MUST sit in the account menu.

#### Scenario: Search does nothing

- **WHEN** a signed-in user types into the search dialog's text field and the trimmed query is shorter than 3 characters
- **THEN** the directory stays unchanged, the route stays unchanged, no search request is sent, and the dialog lists no people or message hits

#### Scenario: Grouped Spotlight results

- **WHEN** a signed-in user enters a trimmed query of at least 3 characters in the search dialog
- **THEN** the dialog requests `GET /search` and renders related people and messages in separate groups

#### Scenario: People load more in dialog

- **WHEN** the People group has a non-null `nextCursor` and the user requests more people
- **THEN** the dialog calls `GET /search` with that people cursor and appends new people items without resetting the Messages group

#### Scenario: Messages load more in dialog

- **WHEN** the Messages group has a non-null `nextCursor` and the user requests more messages
- **THEN** the dialog calls `GET /search` with that messages cursor and appends new message items without resetting the People group

#### Scenario: Select person opens private room

- **WHEN** the user selects a person result
- **THEN** the shell opens or reuses the private room via the existing private-room operation, navigates to that room, and closes the dialog

#### Scenario: Select message opens permalink

- **WHEN** the user selects a message result
- **THEN** the shell navigates to `/rooms/:roomId/messages/:messageId` and closes the dialog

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
