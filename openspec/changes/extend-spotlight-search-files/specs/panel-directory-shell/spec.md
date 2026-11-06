# Spec Delta

## MODIFIED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame

A signed-in user in the application shell MUST see a left directory and a content frame on the right. The shell MUST NOT render a top bar. The directory toolbar MUST show an archive control at the leading side and, at the trailing side, a mention control immediately before a search control. The mention control MUST be an icon. Activating the search icon, or pressing Command or Control together with K while focus is not in an editable field, MUST open one dialog centered on the shell. The dialog MUST contain one text field. While the trimmed query is shorter than 3 characters, text typed into that field MUST NOT filter the directory, MUST NOT change the route, and MUST NOT send a search request, and the dialog MUST NOT list people, room, message, or file results. When the trimmed query reaches at least 3 characters, the dialog MUST request the grouped `GET /search` response and MUST show related people, rooms, messages, and files in separate Spotlight groups in that order, with keyboard navigation and independent per-group load more against that same endpoint. A room result whose `archivedAt` is set MUST show an archive icon. Selecting a person result whose `privateRoomId` is set MUST close the dialog, navigate immediately to `/rooms/:privateRoomId`, and MUST call the existing private-room open in the background so a hidden room is restored without blocking navigation. Selecting a person result whose `privateRoomId` is null MUST open or reuse the private room through the existing private-room operation, wait for that result, navigate to that room, and close the dialog. Selecting a room result MUST close the dialog and navigate to `/rooms/:roomId`. Selecting a `GROUP` room MUST also unhide that room in the background through the existing hidden endpoint without blocking navigation. Selecting a message result MUST navigate to `/rooms/:roomId/messages/:messageId` and close the dialog. A file row MUST use `originalName` as its title and MUST show the room name on the second line. When `preview` is non-empty, that second line MUST also show `preview` after the room name. A file row MUST NOT show a presence indicator. Selecting a file result MUST close the dialog and navigate to `/rooms/:roomId/messages/:messageId` for that item's `messageId` and room id. Pressing Escape, activating the search control again, pressing Command or Control together with K, or dismissing the dialog MUST close it. When the dialog is already open, Command or Control together with K MUST close it even if focus is in the dialog's text field. Sign-in, registration, and join screens MUST stay outside this shell and MUST NOT show the search control, the mention control, or the dialog. The notification control MUST sit in the directory footer, at the trailing side of the account trigger. The theme control and the locale control for a signed-in user MUST sit in the account menu.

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

#### Scenario: Select group room unhides in the background

- **WHEN** the user selects a `GROUP` room result
- **THEN** the shell navigates to that room immediately and calls the existing hidden endpoint in the background with hidden false

#### Scenario: Select message opens permalink

- **WHEN** the user selects a message result
- **THEN** the shell navigates to `/rooms/:roomId/messages/:messageId` and closes the dialog

#### Scenario: File row shows the name, room, and preview

- **WHEN** Spotlight lists a file whose `preview` is non-empty
- **THEN** that row's title is `originalName` and its second line shows the room name and that preview, with no presence indicator

#### Scenario: File row with an empty preview shows the room name

- **WHEN** Spotlight lists a file whose `preview` is empty
- **THEN** that row's title is `originalName` and its second line shows the room name

#### Scenario: Select file opens the owning message

- **WHEN** the user selects a file result
- **THEN** the shell navigates to `/rooms/:roomId/messages/:messageId` for that file's room and `messageId` and closes the dialog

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
