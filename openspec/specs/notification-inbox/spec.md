# notification-inbox Specification

## Purpose

Oturum sahibinin kendi in-app bildirimlerini kabuktaki zilde, okunmamış ve okunmuş olarak ayrı görmesini ve tek satırı okundu yapmasını tanımlar.

## Requirements

### Requirement: The caller lists only their own notifications
A signed-in user MUST be able to list their notifications, newest `createdAt` first when no sort is given. The list MUST be cursor-paged. `filter[unread]=true` MUST return only rows whose `readAt` is empty. `filter[unread]=false` MUST return only rows whose `readAt` is set. Omitting `filter[unread]` MUST return both. A row belonging to another user MUST NOT appear. A request without a valid session MUST be rejected with `401`.

#### Scenario: Unread filter
- **WHEN** a signed-in user lists notifications with `filter[unread]=true`
- **THEN** the page contains only that user's rows whose `readAt` is empty, newest first

#### Scenario: Read filter
- **WHEN** a signed-in user lists notifications with `filter[unread]=false`
- **THEN** the page contains only that user's rows whose `readAt` is set, newest first

#### Scenario: Omitted filter returns both
- **WHEN** a signed-in user lists notifications without `filter[unread]`
- **THEN** the page contains that user's read and unread rows

#### Scenario: Another user's rows stay hidden
- **WHEN** a signed-in user lists notifications and another user has rows
- **THEN** those rows are absent

#### Scenario: No session
- **WHEN** a request lists notifications without a valid session
- **THEN** the system responds with `401`

### Requirement: The caller marks one of their notifications read
A signed-in user MUST be able to mark one of their notifications read. The stored `readAt` MUST be set when it was empty, and the response MUST include that timestamp. Marking a notification that already has `readAt` MUST keep the original timestamp and MUST succeed. A missing id, or an id owned by another user, MUST respond with `404` and `NOTIFICATION_NOT_FOUND` and MUST NOT change any row. A request without a valid session MUST be rejected with `401`.

#### Scenario: First mark sets readAt
- **WHEN** a signed-in user marks their unread notification read
- **THEN** the response includes a `readAt` timestamp and a later unread list omits that row

#### Scenario: Second mark keeps the original time
- **WHEN** a signed-in user marks a notification that already has `readAt`
- **THEN** the response succeeds and `readAt` is unchanged

#### Scenario: Someone else's notification
- **WHEN** a signed-in user marks a notification id they do not own
- **THEN** the system responds with `404` and `NOTIFICATION_NOT_FOUND` and no row changes

### Requirement: A join notification stores the names the bell can translate
When acceptance writes a `project.member_joined` notification, its `data` MUST include `projectSlug`, `joinedUserId`, `projectName`, and `joinedUserEmail`. `projectName` MUST be the project name and `joinedUserEmail` MUST be the joined user's email. `title` and `body` MUST remain non-empty English text that includes the project name and the joined user's email.

#### Scenario: Join data includes name and email
- **WHEN** a user joins through an active token and notifications are enabled
- **THEN** each admin notification of type `project.member_joined` has `projectName` and `joinedUserEmail` in `data`, plus `projectSlug` and `joinedUserId`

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

### Requirement: The bell chooses the tab once per opening
When the dropdown opens and the user has at least one unread notification, the Unread tab MUST be active. When the user has no unread notification, the Read tab MUST be active, including when the read list is also empty. Both tabs MUST stay selectable after that choice. Marking the last unread notification read while the dropdown is open MUST leave the Unread tab active and MUST show that tab's empty state in the active locale. The choice MUST NOT move to the Read tab because the unread list became empty.

#### Scenario: Unread exists
- **WHEN** a signed-in user opens the bell and has an unread notification
- **THEN** the Unread tab is active

#### Scenario: No unread
- **WHEN** a signed-in user opens the bell and has no unread notification
- **THEN** the Read tab is active

#### Scenario: Both lists empty
- **WHEN** a signed-in user opens the bell and has no notifications
- **THEN** the Read tab is active and shows its empty state in the active locale

#### Scenario: Last unread stays on the empty tab
- **WHEN** the Unread tab is open and the user marks the last unread notification read
- **THEN** the Unread tab stays active and shows its empty state

### Requirement: The eye marks the row read
Each unread row MUST show an eye control on the right, with an accessible name in the active locale. Activating it MUST mark that notification read and MUST remove the row from the Unread tab. The eye MUST show a busy state until the write settles. A read row MUST NOT show the eye. When the mark fails, the row MUST stay and the dropdown MUST show the active-locale message for the error code. A successful mark MUST NOT show a success acknowledgement.

#### Scenario: Eye clears the unread row
- **WHEN** a signed-in user activates the eye on an unread row
- **THEN** that row leaves the Unread tab and a later read list includes it

#### Scenario: Read rows have no eye
- **WHEN** the Read tab shows a notification
- **THEN** that row has no eye control

#### Scenario: Failed mark stays in the dropdown
- **WHEN** marking a row read fails with `NOTIFICATION_NOT_FOUND`
- **THEN** the row remains and the dropdown shows the active-locale message for that code

### Requirement: The row text uses the active locale when the join names are present
A `project.member_joined` row whose `data` includes non-empty `projectName` and `joinedUserEmail` MUST show one active-locale sentence that includes both values. A row of that type missing either value, and a row of any other type, MUST show the stored `title`. The dropdown row MUST NOT show the stored `body`.

#### Scenario: Join sentence follows the locale
- **WHEN** the active locale is Turkish and a `project.member_joined` row has `projectName` and `joinedUserEmail`
- **THEN** the row shows a Turkish sentence that includes that project name and that email

#### Scenario: Missing names fall back to the stored title
- **WHEN** a `project.member_joined` row has no `projectName`
- **THEN** the row shows the stored `title`

### Requirement: The bell shows the unread page count
The bell MUST show the number of unread notifications on the first unread page. When a further unread page exists, the badge MUST show that this page of 10 is full. When the user has no unread notification, the bell MUST show no count.

#### Scenario: Three unread
- **WHEN** a signed-in user has 3 unread notifications and no further unread page
- **THEN** the bell badge shows 3

#### Scenario: More than one unread page
- **WHEN** a signed-in user has more than 10 unread notifications
- **THEN** the bell badge shows that the first page of 10 is full

#### Scenario: Nothing unread
- **WHEN** a signed-in user has no unread notification
- **THEN** the bell shows no count

### Requirement: The bell catches up without a reload
While the authenticated shell stays open, the badge and the Unread tab MUST show a newly stored unread notification within 60 seconds without a full page reload. Opening the dropdown MUST request the lists again.

#### Scenario: A join appears while the shell stays open
- **WHEN** another session joins a project and the admin's shell stays open
- **THEN** within 60 seconds the admin's bell counts that unread notification without a full page reload

#### Scenario: Opening refreshes the lists
- **WHEN** a signed-in user opens the bell
- **THEN** the tabs show the notifications stored at that opening

### Requirement: A disabled notification service looks empty
When notifications are disabled, listing notifications MUST return an empty page and MUST NOT read or write notification rows. The dropdown MUST show the active tab's empty state and the bell MUST show no count. When the notification list responds with `404`, the dropdown MUST show the same empty state. When the list fails with any other status and a domain error code, the dropdown MUST show the active-locale message for that code.

#### Scenario: Notifications are off
- **WHEN** notifications are disabled and a signed-in user lists notifications
- **THEN** the page is empty and no notification row is read or written

#### Scenario: A missing list still looks empty
- **WHEN** the notification list responds with `404`
- **THEN** the open tab shows its empty state and the bell shows no count

#### Scenario: A domain list error stays in the dropdown
- **WHEN** the notification list fails with a domain error code
- **THEN** the dropdown shows the active-locale message for that code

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
