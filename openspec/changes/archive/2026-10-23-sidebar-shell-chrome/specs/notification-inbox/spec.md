# Spec Delta

## MODIFIED Requirements

### Requirement: The bell opens two tabs of ten
The authenticated app shell MUST show a bell in the directory footer, at the trailing side of the account trigger. Opening the bell MUST show an Unread tab and a Read tab, with labels in the active locale. The Unread tab MUST request that user's unread notifications. The Read tab MUST request that user's read notifications. Each tab MUST show at most 10 notifications, newest first. When a further page exists, the open tab MUST show a control whose label is in the active locale, and activating it MUST append the next 10 of that same tab. When no further page exists, that control MUST be absent. The bell MUST NOT add a notification route. Auth and join screens MUST NOT show the bell.

#### Scenario: Bell sits in the directory toolbar
- **WHEN** a signed-in user views the application shell
- **THEN** the bell is in the directory footer at the trailing side of the account trigger and the shell shows no top bar

#### Scenario: Unread tab is the caller's unread page
- **WHEN** a signed-in user opens the bell and has unread notifications
- **THEN** the Unread tab shows at most 10 of that user's unread notifications, newest first

#### Scenario: More loads the open tab
- **WHEN** the open tab has a further page and the user activates the more control
- **THEN** the next 10 notifications of that same tab appear after the ones already shown

#### Scenario: More is absent on the last page
- **WHEN** the open tab has no further page
- **THEN** the more control is absent

#### Scenario: No notification route
- **WHEN** a signed-in user opens the bell
- **THEN** the panel stays on the current route
