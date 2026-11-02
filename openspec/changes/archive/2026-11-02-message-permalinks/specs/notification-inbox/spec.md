# Spec Delta

## ADDED Requirements

### Requirement: A mention row opens the message permalink and marks the notification read
Activating a `message.mentioned` row whose `data` includes a non-empty `roomId` and `messageId` MUST close the bell, mark that notification read, and open `/rooms/:roomId/messages/:messageId` for those values. Marking read MUST use the same mark as the eye and MUST NOT show a success acknowledgement. A later unread list MUST omit that row. When the mark fails, the panel MUST still open that permalink and MUST show the active-locale message for the error code after the bell closes or on the destination screen. Activating the eye on that row MUST still only mark it read and MUST NOT change the route. A `project.member_joined` row, and a `message.mentioned` row missing `roomId` or `messageId`, MUST NOT change the route when activated. The bell MUST NOT add a notification list route.

#### Scenario: Mention row opens the message
- **WHEN** a signed-in user activates an unread `message.mentioned` row whose `data` has a room id and a message id
- **THEN** the bell closes, that notification is read, and the panel opens `/rooms/:roomId/messages/:messageId` for those ids

#### Scenario: Eye still does not navigate
- **WHEN** a signed-in user activates the eye on an unread `message.mentioned` row
- **THEN** that row leaves the Unread tab and the route does not change

#### Scenario: Join row does not navigate
- **WHEN** a signed-in user activates a `project.member_joined` row
- **THEN** the panel stays on the current route
