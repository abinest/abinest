# panel-directory-shell Spec Delta

## ADDED Requirements

### Requirement: Direct section launches searchable private chats
The signed-in directory MUST always render a `Direct` section, including when the caller has no visible private rooms. The section heading MUST provide an accessible add-private-chat control. Activating it MUST open a keyboard-accessible search surface whose input is distinct from the global directory filter. The panel MUST NOT call the API while the trimmed value has fewer than two characters. For a valid value it MUST call `GET /rooms/private?search=<value>`, show a pending state, and render the returned users with enough identity context to distinguish equal names. It MUST render a no-results state for an empty result and a retryable localized error state for a failed search. Stale or out-of-order responses MUST NOT replace results for the current value.

Selecting a search result MUST call `PUT /rooms/private/:userId` even when the search result already includes a room, because the idempotent open operation owns room creation and caller visibility restoration. While that request is pending, duplicate selection MUST be prevented. On success, the panel MUST use the returned room id to navigate through the standard room route, close the search surface, close the narrow-screen directory drawer, and provide localized success feedback. On failure, it MUST remain on the search surface, normalize the API error, and provide localized error feedback that permits retry. The panel MUST NOT create a `/dm` draft route or a peer-keyed outbox.

Visible direct-room rows MUST follow the server-provided latest-activity order, MUST keep existing unread presentation and controls, and MUST open through the same standard room route. Drafts and sends after selection MUST use the existing room-id-keyed outbox, including reload, retry, and send-failure behavior.

#### Scenario: Empty Direct section still offers a launcher
- **WHEN** the caller has no visible private rooms
- **THEN** the directory still shows the `Direct` heading and its add-private-chat control

#### Scenario: Short value stays local
- **WHEN** the caller enters a trimmed search value shorter than two characters
- **THEN** the panel shows search guidance and sends no private-user search request

#### Scenario: Search returns existing and new conversations
- **WHEN** a valid search matches one user with an existing private room and one user without a room
- **THEN** both users are rendered and their room context does not change until one is selected

#### Scenario: Existing hidden room is selected
- **WHEN** the caller selects a result whose room is hidden for the caller
- **THEN** the panel calls the open endpoint, navigates to the returned standard room route, and the caller sees the restored room

#### Scenario: User without a room is selected
- **WHEN** the caller selects a result with `room` null
- **THEN** the panel calls the open endpoint and navigates to the newly created room while the untouched peer continues not to see the empty room

#### Scenario: Narrow-screen selection closes directory
- **WHEN** a user is selected while the directory is presented as the narrow-screen drawer
- **THEN** successful navigation closes both the private search surface and the directory drawer

#### Scenario: Search response arrives out of order
- **WHEN** a response for an older search value arrives after the current search response
- **THEN** the panel retains the current value's pending or result state

#### Scenario: Open fails and can be retried
- **WHEN** the room-open request fails
- **THEN** the panel stays in the search surface, reports the normalized localized error, and permits another selection attempt

#### Scenario: Private room uses existing outbox
- **WHEN** the caller drafts or sends after navigating to a selected private room
- **THEN** the draft and pending message are keyed by the returned room id and follow existing outbox behavior
