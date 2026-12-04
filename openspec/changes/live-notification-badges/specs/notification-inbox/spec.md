# Spec Delta

## MODIFIED Requirements

### Requirement: The Notifications view catches up without a reload
While the authenticated shell stays open, whichever view is active, the Notifications rail badge and the Unread tab MUST show a newly stored unread notification whose type is not `message.mentioned` without a full page reload and without waiting for a timed refresh, as soon as the realtime connection delivers the change. When the realtime connection is re-established, they MUST show the notifications stored while it was down. A newly stored `message.mentioned` notification MUST NOT appear in the Notifications view and MUST NOT increase its badge. Switching to the Notifications view MUST request the lists again.

#### Scenario: A join appears while the shell stays open
- **WHEN** another session joins a project and the admin's shell stays open and connected
- **THEN** the admin's Notifications rail item counts that unread notification without a full page reload and without waiting for a timed refresh

#### Scenario: A missed call appears in the open view
- **WHEN** a `call.missed` notification is stored while the Notifications view is active on the Unread tab and the shell is connected
- **THEN** that row appears in the Unread tab without a full page reload

#### Scenario: A reconnect shows what was missed
- **WHEN** a non-mention notification is stored while the shell's realtime connection is down and the connection is then re-established
- **THEN** the Notifications rail badge counts that notification without a full page reload

#### Scenario: A mention does not appear on the bell
- **WHEN** a `message.mentioned` notification is stored for the signed-in user and the shell stays open
- **THEN** the Notifications rail badge and the Unread tab omit that row

#### Scenario: Opening refreshes the lists
- **WHEN** a signed-in user switches to Notifications
- **THEN** the tabs show the non-mention notifications stored at that switch

### Requirement: The Mentions view catches up without a reload
While the authenticated shell stays open, whichever view is active, the Mentions rail badge and the mention list MUST show a newly stored unread `message.mentioned` notification without a full page reload and without waiting for a timed refresh, as soon as the realtime connection delivers the change. When the realtime connection is re-established, they MUST show the mentions stored while it was down. Switching to the Mentions view MUST request the list again.

#### Scenario: A mention appears while the shell stays open
- **WHEN** a `message.mentioned` notification is stored for the signed-in user and the shell stays open and connected
- **THEN** the Mentions rail badge counts that unread notification without a full page reload and without waiting for a timed refresh

#### Scenario: A mention appears in the open view
- **WHEN** a `message.mentioned` notification is stored while the Mentions view is active and the shell is connected
- **THEN** that row appears at the top of the list without a full page reload

#### Scenario: A reconnect shows missed mentions
- **WHEN** a `message.mentioned` notification is stored while the shell's realtime connection is down and the connection is then re-established
- **THEN** the Mentions rail badge counts that notification without a full page reload

#### Scenario: Opening refreshes the mention list
- **WHEN** a signed-in user switches to Mentions
- **THEN** the list shows the `message.mentioned` notifications stored at that switch

## ADDED Requirements

### Requirement: A read mark reaches the user's other sessions
When a signed-in user marks a notification read, or marks all notifications read, in one tab or device, the user's other open and connected shells MUST show the result without a full page reload and without waiting for a timed refresh. The Notifications and Mentions rail badges MUST drop the rows that became read, the Unread tab MUST omit them, and the mention list MUST show their titles in the muted color.

#### Scenario: A mention read in one tab is read in another
- **WHEN** a user has two tabs open and activates the eye on an unread mention row in the first tab
- **THEN** the second tab's Mentions rail badge no longer counts that mention and its mention list shows that row as read

#### Scenario: A notification read on one device leaves the other device's Unread tab
- **WHEN** a user marks an unread `call.missed` notification read on one device while another device shows the Unread tab
- **THEN** that row leaves the other device's Unread tab and its Notifications rail badge drops by one

#### Scenario: Another user's sessions are unaffected
- **WHEN** a user marks one of their notifications read
- **THEN** no other user's rail badges or lists change because of that mark
