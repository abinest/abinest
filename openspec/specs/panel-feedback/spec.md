# panel-feedback Specification

## Purpose

Defines distinguishable feedback for user-initiated API writes: that the operation is in progress, that it succeeded, and that it failed. An error stays in the page flow; success is a short-lived confirmation.

## Requirements

### Requirement: A write shows that it is in progress
While a user-initiated API write is in flight, the control that started it MUST show a busy state. The busy state MUST clear when the write succeeds or fails. A page read that the user did not start as a write MUST keep its existing in-page pending text and MUST NOT use this busy control as its only pending indicator. Sending a chat, private, or group message, a thread root, or a thread reply MUST NOT put the control that started it into a busy state. That write MUST show its progress on the outgoing row. Saving a message edit MUST put the save control into a busy state until that patch succeeds or fails. Cancel MUST NOT put a control into a busy state.

#### Scenario: Save stays busy until the write settles
- **WHEN** a signed-in user submits a project update or a user update
- **THEN** the submit control shows a busy state until that write succeeds or fails

#### Scenario: Page read keeps its own pending text
- **WHEN** a signed-in user opens a list or a detail screen and the read is still pending
- **THEN** the screen shows its in-page pending text

#### Scenario: A room send leaves the control available
- **WHEN** a member submits a valid chat body, thread, or reply
- **THEN** the control that submitted it does not show a busy state

#### Scenario: A message edit save stays busy
- **WHEN** a member submits a valid message edit
- **THEN** the save control shows a busy state until that patch succeeds or fails

### Requirement: A failed write shows the translated error in the page flow
When a user-initiated API write fails, the panel MUST show the active-locale message for the shared error code in the content flow of the form or list that started the write. The panel MUST NOT show that failure as a floating message or a notification. The panel MUST NOT show the raw server detail string. A later successful retry of that write MUST remove the error from the page. Invalid field input MUST stay on the invalid field, MUST NOT be sent, and MUST NOT appear in the write-error region. A failed chat, private, or group message, thread root, or thread reply MUST show the active-locale message for that code on the outgoing row and MUST NOT show it in the composer. Retry for that write MUST be on the outgoing row. A failed message edit MUST show the active-locale message for that code in the composer that is in edit mode and MUST NOT show it on an outgoing row.

#### Scenario: Invalid credentials stay on the sign-in form
- **WHEN** sign-in fails with `AUTH_INVALID_CREDENTIALS`
- **THEN** the sign-in form shows the active-locale message for that code in its content flow and no floating error appears

#### Scenario: Last admin stays on the user form
- **WHEN** a role update fails with `USER_LAST_ADMIN`
- **THEN** the user form shows the active-locale message for that code in its content flow and no floating error appears

#### Scenario: Project write failure stays on the project screen
- **WHEN** a project update or delete fails with `PROJECT_NOT_FOUND` or `PROJECT_INSUFFICIENT_ROLE`
- **THEN** the project screen shows the active-locale message for that code in its content flow and no floating error appears

#### Scenario: Successful retry clears the error
- **WHEN** a write that previously failed succeeds on a later attempt
- **THEN** the write-error text is no longer shown

#### Scenario: Invalid fields do not use the write-error region
- **WHEN** the user submits a form the client schema rejects
- **THEN** the invalid field shows its locale validation message, no request is sent, and the write-error region stays empty

#### Scenario: A failed room send stays on the outgoing row
- **WHEN** a chat, thread, or reply send fails
- **THEN** the outgoing row shows the active-locale message for that code and the composer shows no write error

#### Scenario: A failed message edit stays in the composer
- **WHEN** a message edit patch fails
- **THEN** the composer in edit mode shows the active-locale message for that code and no outgoing row is added

### Requirement: A successful write shows a short-lived acknowledgement
When a user-initiated API write succeeds, the panel MUST show a short-lived success acknowledgement in the active locale. The text MUST name the completed action. The acknowledgement MUST remain visible when that success changes the route. The panel MUST NOT place this acknowledgement in the form or list content flow. Changing the theme or the locale MUST NOT show a success acknowledgement. A page read completing MUST NOT show a success acknowledgement. Marking an in-app notification read MUST NOT show a success acknowledgement. A successful chat, private, or group message, thread root, or thread reply MUST NOT show a success acknowledgement. A successful message edit MUST NOT show a success acknowledgement.

#### Scenario: Update on the same screen
- **WHEN** a project update or a user update succeeds and the screen stays in place
- **THEN** a short-lived success acknowledgement names that save in the active locale

#### Scenario: Create survives the route change
- **WHEN** creating a project succeeds and the panel opens that project's screen
- **THEN** a short-lived success acknowledgement that names the create is still visible

#### Scenario: Delete survives the route change
- **WHEN** deleting a project succeeds and the panel returns to the project list
- **THEN** a short-lived success acknowledgement that names the delete is still visible

#### Scenario: Sign-in and sign-up
- **WHEN** sign-in or sign-up succeeds and the panel opens the next screen
- **THEN** a short-lived success acknowledgement that names that action is still visible

#### Scenario: Sign-out
- **WHEN** the user signs out and the local session ends
- **THEN** the panel opens the sign-in screen and a short-lived success acknowledgement that names sign-out is visible

#### Scenario: Sign-out request failure stays silent
- **WHEN** the sign-out request fails and the local session still ends
- **THEN** the panel opens the sign-in screen, shows the sign-out success acknowledgement, and does not show a write error

#### Scenario: Theme and locale stay quiet
- **WHEN** the user changes the theme or the locale
- **THEN** the appearance or language updates and no success acknowledgement appears

#### Scenario: A completed read stays quiet
- **WHEN** a list or detail read succeeds
- **THEN** the screen shows the loaded data and no success acknowledgement appears

#### Scenario: Marking a notification read stays quiet
- **WHEN** a signed-in user marks an in-app notification read from the bell
- **THEN** no success acknowledgement appears

#### Scenario: A room send stays quiet
- **WHEN** a chat, thread, or reply send succeeds
- **THEN** no success acknowledgement appears

#### Scenario: A message edit stays quiet
- **WHEN** a message edit patch succeeds
- **THEN** no success acknowledgement appears
