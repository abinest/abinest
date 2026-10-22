# Spec Delta

## MODIFIED Requirements

### Requirement: A successful write shows a short-lived acknowledgement
When a user-initiated API write succeeds, the panel MUST show a short-lived success acknowledgement in the active locale. The text MUST name the completed action. The acknowledgement MUST remain visible when that success changes the route. The panel MUST NOT place this acknowledgement in the form or list content flow. Changing the theme or the locale MUST NOT show a success acknowledgement. A page read completing MUST NOT show a success acknowledgement. Marking an in-app notification read MUST NOT show a success acknowledgement.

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
