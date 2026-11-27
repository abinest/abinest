## MODIFIED Requirements

### Requirement: Directory lists the caller's visible tree

The directory MUST load `GET /directory` for the signed-in user. It MUST show each project, that project's workspaces in `position` order, and those workspaces' non-archived `ANNOUNCEMENT` and `CHAT` rooms in `position` order. An empty workspace MUST still appear under its project. It MUST show every visible `directRooms` item in the `Direct` section in response order: a `PRIVATE` room by the other participant's name, and a `GROUP` room by its `name` with a group icon. The directory MUST NOT render a separate groups section. A `PRIVATE` or `GROUP` room whose `hiddenAt` is set MUST NOT appear. A workspace room whose `archivedAt` is set MUST NOT appear while the archive control is off. While the archive control is on, each archived workspace room MUST appear under its own workspace after that workspace's active rooms, visually distinct from an active room, and MUST still show its unread badge when `unreadCount` is greater than zero. A `PRIVATE` room MUST NOT use a room name as its label. While the directory read is pending, the directory MUST show in-column pending text. When the read fails, the directory MUST show the active-locale message for that error code and MUST NOT present an empty tree as success.

#### Scenario: Member sees a project branch and a direct room

- **WHEN** a signed-in member belongs to a project that has a workspace with one chat room and also participates in one visible private room
- **THEN** the directory shows that project, that workspace, that chat room, and the private room labeled with the other participant's name

#### Scenario: Groups are listed under Direct

- **WHEN** the directory response has a group room between two private rooms in `directRooms`
- **THEN** the `Direct` section shows the group in that position with its name and group icon, and no separate groups heading is shown

#### Scenario: Hidden room is omitted

- **WHEN** a private or group room in the directory response has `hiddenAt` set
- **THEN** that room does not appear in the directory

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
Opening `/rooms/:roomId` for a `GROUP` or `ANNOUNCEMENT` room MUST offer one header control that opens a right-side drawer listing that room's roster from the successful room read. A `GROUP` header MUST keep the stacked faces (at most three) and the member count, and that control MUST activate the drawer. An `ANNOUNCEMENT` header MUST show the member count as that control. Stacked faces MUST use each participant's `avatarUpdatedAt` the same way other room faces do. The drawer MUST list every roster person with an avatar, the name when it is non-blank and the email otherwise, and the compact shared public-status indicator. Each listed person's avatar and label MUST be person-profile hotspots. No row MUST show a room or project role label. The list MUST follow the room payload order. An `ANNOUNCEMENT` drawer MUST NOT offer add, remove, leave, rename, search, or a control that opens a private room. A `GROUP` drawer MUST offer the group management controls defined by the group roster management requirement. Activating a listed person MUST open the person-profile dialog for that person and MUST NOT change the route. Dismissing the drawer MUST close it and MUST NOT change the route. A `CHAT` or `PRIVATE` room MUST NOT show this control or this drawer. An archived `ANNOUNCEMENT` room MUST still offer the drawer. The control MUST have an accessible name in the active locale that names the roster. While the viewport is narrower than 1024px, this drawer MUST remain a right-side overlay and MUST NOT replace the left directory drawer.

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
A `GROUP` roster drawer MUST offer an add control with a `GET /people` picker excluding current participants, a remove control on every other participant, a leave control on the caller's row, and a clearable name field saved through `PATCH /rooms/:id`. Remove and leave MUST ask for confirmation. Each write MUST stay busy until settled, show localized success, and show failures as `errors.<code>` in the drawer. After leaving, the panel MUST navigate away.

#### Scenario: Add a participant
- **WHEN** a participant picks Deniz from the add picker
- **THEN** the panel calls `POST /rooms/:id/participants` and the drawer lists Deniz after success

#### Scenario: Leave the group
- **WHEN** the caller confirms leave
- **THEN** the panel calls `DELETE /rooms/:id/participants/<caller id>`, navigates away from the room, and the group disappears from Direct

#### Scenario: Clear the name
- **WHEN** a participant clears the name field and saves
- **THEN** the panel sends `{ "name": null }` and the header shows the derived name

### Requirement: Removed participant sees the room-not-found state
When a `directory.changed` event arrives, the panel MUST refetch the active room read. If the caller is no longer a participant of the open group, the screen MUST show the existing `ROOM_NOT_FOUND` state with no composer, and the room's live subscription MUST end.

#### Scenario: Removed while viewing
- **WHEN** Cem has a group open and another participant removes Cem
- **THEN** Cem's screen shows the active-locale `ROOM_NOT_FOUND` message without a composer and the group is gone from Direct
