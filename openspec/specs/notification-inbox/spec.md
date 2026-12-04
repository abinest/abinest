# notification-inbox Specification

## Purpose

Defines how the session owner sees their own in-app notifications in the shell bell, separated into unread and read, and marks a single row as read.

## Requirements

### Requirement: The caller lists only their own notifications
A signed-in user MUST be able to list their notifications, newest `createdAt` first when no sort is given. The list MUST be cursor-paged. `filter[unread]=true` MUST return only rows whose `readAt` is empty. `filter[unread]=false` MUST return only rows whose `readAt` is set. Omitting `filter[unread]` MUST return both. `filter[type]` when present MUST be a non-empty string of at most 120 characters and MUST return only rows whose `type` equals that value. `filter[excludeType]` when present MUST be a non-empty string of at most 120 characters and MUST return only rows whose `type` differs from that value. Omitting both type filters MUST return every type. A type filter and `filter[unread]` MUST both apply. Sending both `filter[type]` and `filter[excludeType]`, or sending an empty type filter value, MUST be rejected with `422` and `VALIDATION_FAILED` and MUST NOT return a page. A row belonging to another user MUST NOT appear. A request without a valid session MUST be rejected with `401`.

#### Scenario: Unread filter
- **WHEN** a signed-in user lists notifications with `filter[unread]=true`
- **THEN** the page contains only that user's rows whose `readAt` is empty, newest first

#### Scenario: Read filter
- **WHEN** a signed-in user lists notifications with `filter[unread]=false`
- **THEN** the page contains only that user's rows whose `readAt` is set, newest first

#### Scenario: Omitted filter returns both
- **WHEN** a signed-in user lists notifications without `filter[unread]` and without a type filter
- **THEN** the page contains that user's read and unread rows of every type

#### Scenario: Type filter keeps one type
- **WHEN** a signed-in user lists notifications with `filter[type]=message.mentioned`
- **THEN** the page contains only that user's `message.mentioned` rows

#### Scenario: Exclude type drops one type
- **WHEN** a signed-in user lists notifications with `filter[excludeType]=message.mentioned`
- **THEN** the page contains that user's rows of every other type and no `message.mentioned` row

#### Scenario: Unread and type apply together
- **WHEN** a signed-in user lists notifications with `filter[unread]=true` and `filter[type]=message.mentioned`
- **THEN** the page contains only that user's unread `message.mentioned` rows

#### Scenario: Both type filters are rejected
- **WHEN** a signed-in user lists notifications with both `filter[type]` and `filter[excludeType]`
- **THEN** the system responds with `422` and `VALIDATION_FAILED` and returns no page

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

### Requirement: The Notifications view shows two tabs of ten
The authenticated app shell MUST offer a Notifications item on the activity rail. Its view MUST show an Unread tab and a Read tab, with labels in the active locale. The Unread tab MUST request that user's unread notifications with `filter[excludeType]=message.mentioned`. The Read tab MUST request that user's read notifications with `filter[excludeType]=message.mentioned`. Each tab MUST show at most 10 notifications, newest first. When a further page exists, the open tab MUST show a control whose label is in the active locale, and activating it MUST append the next 10 of that same tab. When no further page exists, that control MUST be absent. A `message.mentioned` row MUST NOT appear in either tab. Activating a notification row MUST NOT change the route. The view MUST NOT add a notification route. Auth and join screens MUST NOT show the Notifications item.

#### Scenario: Bell sits in the directory toolbar
- **WHEN** a signed-in user views the application shell
- **THEN** Notifications is an item on the activity rail, the directory footer shows no notification control, and the shell shows no top bar

#### Scenario: Unread tab is the caller's unread page
- **WHEN** a signed-in user switches to Notifications and has unread notifications whose type is not `message.mentioned`
- **THEN** the Unread tab shows at most 10 of that user's unread notifications of those types, newest first

#### Scenario: Mentions stay out of the bell
- **WHEN** a signed-in user switches to Notifications and has a `message.mentioned` notification
- **THEN** that row is absent from both tabs

#### Scenario: A bell row does not navigate
- **WHEN** a signed-in user activates a `project.member_joined` row in the Notifications view
- **THEN** the panel stays on the current route

#### Scenario: More loads the open tab
- **WHEN** the open tab has a further page and the user activates the more control
- **THEN** the next 10 notifications of that same tab appear after the ones already shown

#### Scenario: More is absent on the last page
- **WHEN** the open tab has no further page
- **THEN** the more control is absent

#### Scenario: No notification route
- **WHEN** a signed-in user switches to Notifications
- **THEN** the panel stays on the current route

### Requirement: The Notifications view chooses the tab on each switch
Each time the Notifications view becomes active, including when the shell opens with Notifications restored as the active view, the panel MUST choose the tab once from the unread list, which MUST exclude `message.mentioned`. When that list has at least one notification, the Unread tab MUST be active. When that list is empty, the Read tab MUST be active, including when the read list is also empty and including when the user has only unread `message.mentioned` notifications. Both tabs MUST stay selectable after that choice. Marking the last unread notification read while the view stays active MUST leave the Unread tab active and MUST show that tab's empty state in the active locale. The choice MUST NOT move to the Read tab because the unread list became empty. A list refresh while the view stays active MUST NOT choose the tab again.

#### Scenario: Unread exists
- **WHEN** a signed-in user switches to Notifications and has an unread notification whose type is not `message.mentioned`
- **THEN** the Unread tab is active

#### Scenario: No unread
- **WHEN** a signed-in user switches to Notifications and has no unread notification outside `message.mentioned`
- **THEN** the Read tab is active

#### Scenario: Only mentions are unread
- **WHEN** a signed-in user switches to Notifications and every unread notification is `message.mentioned`
- **THEN** the Read tab is active

#### Scenario: Both lists empty
- **WHEN** a signed-in user switches to Notifications and has no notifications
- **THEN** the Read tab is active and shows its empty state in the active locale

#### Scenario: Last unread stays on the empty tab
- **WHEN** the Unread tab is open and the user marks the last unread notification read
- **THEN** the Unread tab stays active and shows its empty state

#### Scenario: A restored view chooses the tab
- **WHEN** the shell opens with Notifications restored as the active view and the user has an unread notification whose type is not `message.mentioned`
- **THEN** the Unread tab is active

#### Scenario: Switching back chooses again
- **WHEN** a signed-in user picks the Read tab, switches to Directory, and switches back to Notifications while an unread notification outside `message.mentioned` exists
- **THEN** the Unread tab is active

### Requirement: The eye marks the row read
Each unread row MUST show an eye control on the right, with an accessible name in the active locale. Activating it MUST mark that notification read and MUST remove the row from the Unread tab. The eye MUST show a busy state until the write settles. A read row MUST NOT show the eye. When the mark fails, the row MUST stay and the Notifications view MUST show the active-locale message for the error code. A successful mark MUST NOT show a success acknowledgement.

#### Scenario: Eye clears the unread row
- **WHEN** a signed-in user activates the eye on an unread row
- **THEN** that row leaves the Unread tab and a later read list includes it

#### Scenario: Read rows have no eye
- **WHEN** the Read tab shows a notification
- **THEN** that row has no eye control

#### Scenario: Failed mark stays in the dropdown
- **WHEN** marking a row read fails with `NOTIFICATION_NOT_FOUND`
- **THEN** the row remains and the Notifications view shows the active-locale message for that code

### Requirement: The row text uses the active locale when the join names are present
A `project.member_joined` row whose `data` includes non-empty `projectName` and `joinedUserEmail` MUST show one active-locale sentence that includes both values. A `call.missed` row whose `data` includes non-empty `callerEmail` MUST show one active-locale missed-call sentence that uses `callerName` when it is non-empty and `callerEmail` otherwise. When that row's `data` also has `roomKind` `GROUP` and a non-empty `roomName`, the sentence MUST also name that group. A row of either type missing those values, and a row of any other type, MUST show the stored `title`. A Notifications view row MUST NOT show the stored `body`.

#### Scenario: Join sentence follows the locale
- **WHEN** the active locale is Turkish and a `project.member_joined` row has `projectName` and `joinedUserEmail`
- **THEN** the row shows a Turkish sentence that includes that project name and that email

#### Scenario: Missing names fall back to the stored title
- **WHEN** a `project.member_joined` row has no `projectName`
- **THEN** the row shows the stored `title`

#### Scenario: Missed call sentence follows the locale
- **WHEN** the active locale is Turkish and a `call.missed` row has `callerName` `Ada` and `callerEmail`
- **THEN** the row shows a Turkish missed-call sentence that includes `Ada`

#### Scenario: Missed call without a name uses the email
- **WHEN** a `call.missed` row has a null `callerName` and a non-empty `callerEmail`
- **THEN** the row's sentence uses the email

#### Scenario: Missed group call names the group
- **WHEN** a `call.missed` row has `callerName` `Ada`, `roomKind` `GROUP` and `roomName` `Project Team`
- **THEN** the row shows the active-locale sentence that Ada called in Project Team

#### Scenario: Notification stored before group calls
- **WHEN** a `call.missed` row has `callerName` `Ada` and no `roomKind`
- **THEN** the row shows the private missed-call sentence that includes `Ada`

### Requirement: The Notifications rail item shows the unread page count
The Notifications rail item MUST show the number of unread notifications on the first unread page that excludes `message.mentioned`. When a further unread page of that same filter exists, the badge MUST show that this page of 10 is full. When that page is empty, the item MUST show no count. Unread `message.mentioned` rows MUST NOT increase this badge. The badge MUST show whichever view is active.

#### Scenario: Three unread
- **WHEN** a signed-in user has 3 unread notifications whose type is not `message.mentioned` and no further unread page of that filter
- **THEN** the Notifications rail badge shows 3

#### Scenario: More than one unread page
- **WHEN** a signed-in user has more than 10 unread notifications whose type is not `message.mentioned`
- **THEN** the Notifications rail badge shows that the first page of 10 is full

#### Scenario: Mentions do not fill the bell badge
- **WHEN** a signed-in user has unread `message.mentioned` notifications and no other unread notification
- **THEN** the Notifications rail item shows no count

#### Scenario: Nothing unread
- **WHEN** a signed-in user has no unread notification
- **THEN** the Notifications rail item shows no count

#### Scenario: The badge shows outside its view
- **WHEN** a signed-in user with 2 unread notifications outside `message.mentioned` has Directory active
- **THEN** the Notifications rail badge shows 2

### Requirement: The Notifications view catches up without a reload
While the authenticated shell stays open, whichever view is active, the Notifications rail badge and the Unread tab MUST show a newly stored unread non-`message.mentioned` notification without a full page reload or a timed refresh, as soon as the realtime connection delivers it. After a reconnect they MUST show those stored while it was down. A newly stored `message.mentioned` notification MUST NOT appear in the view or increase its badge. Switching to the view MUST request the lists again.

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

### Requirement: The Mentions view shows one mixed list of ten
The authenticated app shell MUST offer a Mentions item on the activity rail. Its view MUST show one list of that user's `message.mentioned` notifications, read and unread together, newest `createdAt` first, with no unread tab and no read tab. The list MUST request `filter[type]=message.mentioned` and MUST omit `filter[unread]`. The list MUST show at most 10 notifications. When a further page exists, the list MUST show a control whose label is in the active locale, and activating it MUST append the next 10. When no further page exists, that control MUST be absent. When the list is empty, the view MUST show an empty state in the active locale. The view MUST NOT add a notification route. Auth and join screens MUST NOT show the Mentions item.

#### Scenario: The mention control sits beside search
- **WHEN** a signed-in user views the application shell
- **THEN** Mentions is an item on the activity rail, between Directory and Notifications

#### Scenario: One list mixes read and unread
- **WHEN** a signed-in user switches to Mentions and has both a read and an unread `message.mentioned` notification
- **THEN** both rows appear in one list, newest first, and the view shows no tabs

#### Scenario: Other types stay out
- **WHEN** a signed-in user switches to Mentions and has a `project.member_joined` notification
- **THEN** that row is absent

#### Scenario: More loads the next page
- **WHEN** the mention list has a further page and the user activates the more control
- **THEN** the next 10 `message.mentioned` notifications appear after the ones already shown

#### Scenario: Auth screens hide the control
- **WHEN** a visitor opens sign-in, registration, or a join link
- **THEN** those screens do not show the Mentions item

### Requirement: Unread mentions use the emphasis color
An unread `message.mentioned` row MUST show its title in the active theme's emphasis color. A read `message.mentioned` row MUST show its title in the active theme's muted text color. The same distinction MUST hold in the light theme and the dark theme. The row MUST show the stored `title` and MUST NOT show the stored `body`.

#### Scenario: An unread title is emphasized
- **WHEN** the mention list shows an unread `message.mentioned` row
- **THEN** that row's title uses the active theme's emphasis color

#### Scenario: A read title is muted
- **WHEN** the mention list shows a read `message.mentioned` row
- **THEN** that row's title uses the active theme's muted text color

### Requirement: A mention row shows the directory label
Each `message.mentioned` row MUST show a second line with the label of the room in `data.roomId`, taken from the signed-in user's loaded directory. A `CHAT`, `ANNOUNCEMENT`, or `GROUP` room MUST use that room's name. A `PRIVATE` room MUST use the other participant's name when that name is non-blank, and that participant's email otherwise, and MUST NOT use the stored room name. The label MUST still resolve when that room is archived or when `hiddenAt` is set. While the directory read is pending, the second line MUST be absent. When the directory read has failed, or the room id is absent from the loaded directory, the second line MUST be an active-locale fallback and MUST NOT show the raw room id or the stored name `private`.

#### Scenario: A chat row shows the room name
- **WHEN** a mention row's `roomId` is a chat room named "tasarim" in the loaded directory
- **THEN** the row's second line is "tasarim"

#### Scenario: A private row shows the other person
- **WHEN** a mention row's `roomId` is a private room whose other participant is named "Ada"
- **THEN** the row's second line is "Ada"

#### Scenario: An archived room still has a label
- **WHEN** a mention row's `roomId` is an archived chat room that the directory response includes
- **THEN** the row's second line is that room's name

#### Scenario: A missing room uses the fallback
- **WHEN** a mention row's `roomId` is not in the loaded directory
- **THEN** the second line is the active-locale fallback and does not show that room id

### Requirement: The mention eye marks the row read and leaves it listed
Each unread mention row MUST show an eye control on the right, with an accessible name in the active locale. Activating it MUST mark that notification read, MUST leave the row in the mixed list, and MUST show that title in the muted color. The eye MUST show a busy state until the write settles. A read row MUST NOT show the eye. When the mark fails, the row MUST stay unread and the Mentions view MUST show the active-locale message for the error code. A successful mark MUST NOT show a success acknowledgement. Activating the eye MUST NOT change the route.

#### Scenario: Eye mutes the row
- **WHEN** a signed-in user activates the eye on an unread mention row
- **THEN** that row stays in the list with a muted title, a later unread mention list omits it, and the route does not change

#### Scenario: Read rows have no eye
- **WHEN** the mention list shows a read notification
- **THEN** that row has no eye control

#### Scenario: Failed mark stays emphasized
- **WHEN** marking a mention row read fails with `NOTIFICATION_NOT_FOUND`
- **THEN** the row stays unread and the Mentions view shows the active-locale message for that code

### Requirement: A mention row opens the message permalink
Activating a `message.mentioned` row whose `data` includes a non-empty `roomId` and `messageId` MUST mark that notification read and open `/rooms/:roomId/messages/:messageId` for those values. The Mentions view MUST stay active and MUST keep the list in place. Marking read MUST use the same mark as the eye and MUST NOT show a success acknowledgement. A later unread mention list MUST omit that row. When the mark fails, the panel MUST still open that permalink and MUST show the active-locale message for the error code on the destination screen. Activating the eye on that row MUST still only mark it read and MUST NOT change the route. A `message.mentioned` row missing `roomId` or `messageId` MUST NOT change the route when activated. On a viewport narrower than 1024px, a row that opens a permalink MUST close the directory drawer.

#### Scenario: Mention row opens the message
- **WHEN** a signed-in user activates an unread `message.mentioned` row whose `data` has a room id and a message id
- **THEN** that notification is read, the panel opens `/rooms/:roomId/messages/:messageId` for those ids, and the Mentions view stays active

#### Scenario: Several mentions in a row
- **WHEN** a signed-in user activates one mention row and then another in the Mentions view on a wide viewport
- **THEN** each activation opens its permalink without the user switching views in between

#### Scenario: Eye still does not navigate
- **WHEN** a signed-in user activates the eye on an unread `message.mentioned` row
- **THEN** the route does not change and the row stays in the mixed list

#### Scenario: A row without a message id stays put
- **WHEN** a signed-in user activates a `message.mentioned` row whose `data` has no `messageId`
- **THEN** the panel stays on the current route

#### Scenario: A narrow drawer closes on the permalink
- **WHEN** a signed-in user on a viewport narrower than 1024px activates a mention row that has a room id and a message id
- **THEN** the directory drawer closes and the panel opens that permalink

### Requirement: The Mentions rail item shows the unread mention page count
The Mentions rail item MUST show the number of unread `message.mentioned` notifications on the first page of `filter[unread]=true` and `filter[type]=message.mentioned`. When a further page of that filter exists, the badge MUST show that this page of 10 is full. When that page is empty, the item MUST show no count. Unread notifications of any other type MUST NOT increase this badge. The badge MUST show whichever view is active.

#### Scenario: Three unread mentions
- **WHEN** a signed-in user has 3 unread `message.mentioned` notifications and no further unread page of that type
- **THEN** the Mentions rail badge shows 3

#### Scenario: More than one unread mention page
- **WHEN** a signed-in user has more than 10 unread `message.mentioned` notifications
- **THEN** the Mentions rail badge shows that the first page of 10 is full

#### Scenario: A join does not fill the mention badge
- **WHEN** a signed-in user has an unread `project.member_joined` notification and no unread mention
- **THEN** the Mentions rail item shows no count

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

### Requirement: Notifications always list stored rows
Listing notifications MUST always read the caller's stored notification rows, whatever the Redis and mail configuration of the instance.

#### Scenario: A fresh instance lists normally
- **WHEN** a signed-in user lists notifications on an instance without Redis or mail
- **THEN** the page contains that user's stored notifications

### Requirement: A failed notification list stays contained
When the notification list responds with `404`, the Notifications view MUST show the active tab's empty state and its rail item MUST show no count. The Mentions view and its rail item MUST do the same when the mention list responds with `404`. When the list fails with any other status and a domain error code, the view that requested it MUST show the active-locale message for that code.

#### Scenario: A missing list still looks empty
- **WHEN** the notification list responds with `404`
- **THEN** the open tab shows its empty state and the Notifications rail item shows no count

#### Scenario: A missing mention list still looks empty
- **WHEN** the mention list responds with `404`
- **THEN** the Mentions view shows its empty state and its rail item shows no count

#### Scenario: A domain list error stays in the dropdown
- **WHEN** the notification list fails with a domain error code
- **THEN** the view that requested it shows the active-locale message for that code

### Requirement: The mention row for the open permalink is selected
While the route is `/rooms/:roomId/messages/:messageId`, the Mentions view row whose `data.roomId` and `data.messageId` match that route MUST show a selected state. No other row MUST show it. When the route changes to anything else, no row MUST show the selected state.

#### Scenario: The opened mention stays highlighted
- **WHEN** a signed-in user activates a mention row and the permalink for that mention opens
- **THEN** that row shows the selected state in the Mentions view

#### Scenario: Leaving the permalink clears the selection
- **WHEN** a signed-in user with a selected mention row opens a room from the Directory view
- **THEN** no row in the Mentions view shows the selected state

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
