## MODIFIED Requirements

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

## ADDED Requirements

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
A signed-in user in the application shell MUST see a left directory and a content frame on the right with no top bar. The directory toolbar MUST show an archive control at the leading side and, at the trailing side, an icon mention control immediately before a search control. The notification control MUST sit in the directory footer, trailing the account trigger. Theme and locale controls MUST sit in the account menu. Sign-in, registration, and join screens MUST stay outside this shell.

#### Scenario: The mention control sits before search
- **WHEN** a signed-in user views the application shell
- **THEN** the archive control is at the leading side of the directory toolbar and the mention control is immediately before the search icon

#### Scenario: Auth screens stay outside the shell
- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the directory, the content frame, the mention control, or the search dialog

#### Scenario: Account menu leaves the top bar
- **WHEN** a signed-in user views the application shell
- **THEN** the shell shows no top bar, the mention icon and the search icon are in the directory toolbar, and the account trigger and the notification control are in the directory footer

### Requirement: Shell search opens one centered dialog
Activating the search icon, or pressing Command or Control with K while focus is not in an editable field, MUST open one centered dialog with one text field. Escape, activating the search control again, Command or Control with K (even from the dialog's field), or dismissing the dialog MUST close it.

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

## REMOVED Requirements

### Requirement: Authenticated shell shows a directory, an inert search, and a content frame
**Reason**: Selecting a group result no longer unhides it, because hiding now means archiving a left group. The requirement also bundled several behaviors.
**Migration**: Replaced by "Shell shows a directory, a content frame, and no top bar", "Shell search opens one centered dialog", "Shell search lists grouped results from three characters", "Selecting a search result navigates without unhiding groups", and "Search file rows name their room". Clients stop calling the hidden endpoint from search.
