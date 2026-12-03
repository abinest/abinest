# Spec Delta

## MODIFIED Requirements

### Requirement: System message fields are consistent
A `USER` message MUST have `systemEvent` null, `subjectUserId` null and `callId` null. A `SYSTEM` message MUST have a non-null `systemEvent`, null `title`, null `parentId`, no mentions, no attachments, and no plugin embeds. `authorId` MUST be the user who performed the action. Only `PARTICIPANT_ADDED` and `PARTICIPANT_REMOVED` MUST set `subjectUserId`, to the added or removed user. Only `GROUP_RENAMED` MAY have a non-empty `body`. Only `CALL` MUST set `callId`, and its `authorId` MUST be the user who started the call. Group lifecycle events MUST occur only in `GROUP` rooms, and `CALL` only in `PRIVATE` and `GROUP` rooms.

#### Scenario: Added participant is the subject
- **WHEN** Ada adds Cem to a group
- **THEN** the system message has author Ada, `systemEvent` `PARTICIPANT_ADDED`, `subjectUserId` Cem, and an empty body

#### Scenario: Leaving has no subject
- **WHEN** Bora leaves a group
- **THEN** the system message has author Bora, `systemEvent` `PARTICIPANT_LEFT`, and `subjectUserId` null

#### Scenario: Call message fields
- **WHEN** Bora hangs up a call that Ada started in their private room
- **THEN** the system message has author Ada, `systemEvent` `CALL`, `callId` set, `subjectUserId` null, and an empty body

#### Scenario: Group call message fields
- **WHEN** the last joined participant leaves a call that Ada started in a group
- **THEN** the group gets one system message with author Ada, `systemEvent` `CALL`, `callId` set, and an empty body

### Requirement: Panel renders system messages as centered event rows
The panel MUST render a `SYSTEM` message as a centered, visually muted row with one active-locale sentence and a time label. The sentence MUST use the current label (name, else email) of the author and subject. A null subject on an added or removed event MUST use an active-locale former-member label. The row MUST NOT show an avatar, edit control, or reply control, and MUST end the current author run. A `CALL` message MUST instead render as a compact call record with the same exclusions, starting at the message text column and equal in width to other call records, so their icons line up: an icon for its direction and outcome, a title chosen from the `call` summary from the viewer's side (completed, missed, declined, or cancelled), the duration of a completed call, and the time. A call the viewer missed MUST be marked with the theme's error color, never by color alone. A null `call` MUST show a generic active-locale call title. In a `GROUP` room, only the caller MUST see the record from their side; every other viewer MUST see the same title naming the caller and the outcome, with no missed marking.

#### Scenario: Added row
- **WHEN** the stream shows a `PARTICIPANT_ADDED` message by Ada with subject Cem
- **THEN** the row reads the active-locale sentence for Ada adding Cem, centered, with no avatar or hover controls

#### Scenario: Current author label is used
- **WHEN** Ada's profile name changes to `Ada L.` after Ada created a group
- **THEN** the `GROUP_CREATED` row uses `Ada L.`

#### Scenario: Cleared name row
- **WHEN** the stream shows a `GROUP_RENAMED` message with an empty body
- **THEN** the row reads the active-locale sentence for removing the group name

#### Scenario: System row breaks an author run
- **WHEN** Bora posts, Bora adds Cem, and Bora posts again
- **THEN** the second Bora message starts a new run and shows Bora's avatar

#### Scenario: Completed call row
- **WHEN** the stream shows a `CALL` message whose call is `COMPLETED` after 4 minutes 12 seconds
- **THEN** the record shows the active-locale completed-call title and the duration `4:12`

#### Scenario: Missed call row for the callee
- **WHEN** Bora views a `CALL` message whose call by Ada ended `MISSED`
- **THEN** the row reads the active-locale sentence for a missed call from Ada

#### Scenario: Completed group call for everyone
- **WHEN** Bora and Deniz view a group's `CALL` message whose call by Ada was `COMPLETED` after 12 minutes 34 seconds, where Bora joined and Deniz did not
- **THEN** both records read the active-locale sentence that Ada started a voice call, with the duration `12:34` and no missed marking

#### Scenario: Unanswered group call
- **WHEN** Bora views a group's `CALL` message whose call by Ada ended `MISSED`
- **THEN** the record reads the active-locale sentence that Ada's call was not answered, with no missed marking

#### Scenario: Caller's own group call
- **WHEN** Ada views the `CALL` message of her group call that ended `CANCELLED`
- **THEN** the record reads the active-locale sentence that she cancelled her call
