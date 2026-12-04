# group-calls Specification

## Purpose

Lets the active participants of a group room hold one voice call together: how it rings, is answered,
joined, left and ended, who can see it, and how the panel offers and labels it.

## Requirements

### Requirement: Participant starts a call in a group room
`POST /rooms/:roomId/calls` by an active participant of a `GROUP` room MUST create a `RINGING` call with `ringExpiresAt` 30 seconds after creation, a `JOINED` participant for the caller, and a `RINGING` participant for every other active participant of the group. Former participants MUST NOT get a participant row. It MUST return `201` with the call view and a media connection.

#### Scenario: Ada calls the group
- **WHEN** Ada starts a call in a group whose active participants are Ada, Bora and Cem
- **THEN** the call is `RINGING`, Ada is `JOINED`, and Bora and Cem are `RINGING`

#### Scenario: Former participant is not rung
- **WHEN** Deniz left the group earlier and Ada starts a call there
- **THEN** the call has no participant row for Deniz

#### Scenario: Nobody else is left
- **WHEN** Ada starts a call in a group where she is the only active participant
- **THEN** the response is `404` with `USER_NOT_FOUND` and no `Call` row exists

#### Scenario: Former participant starts a call
- **WHEN** Deniz starts a call in a group Deniz left
- **THEN** the response is `404` with `ROOM_NOT_FOUND`

### Requirement: Several participants answer a group call
`POST /calls/:id/accept` by a `RINGING` participant of a live group call MUST set that participant `JOINED` with `joinedAt` and return the call view with a media connection, whether the call is `RINGING` or `ACTIVE`. The first such accept MUST set the call `ACTIVE` with `answeredAt`. Accepts from different participants MUST all succeed. An accept by a participant who is not `RINGING`, or on an ended call, MUST get `409` and `CALL_NOT_RINGING`.

#### Scenario: Two people answer
- **WHEN** Bora and Cem accept Ada's ringing group call at the same moment
- **THEN** both receive a media connection, both are `JOINED`, and the call is `ACTIVE`

#### Scenario: Answering a call already in progress
- **WHEN** Bora answered Ada's group call and Cem accepts while still ringing
- **THEN** Cem is `JOINED` and `answeredAt` is unchanged

#### Scenario: Accept after the ring timed out
- **WHEN** Cem became `MISSED` and then sends accept
- **THEN** the response is `409` with `CALL_NOT_RINGING`

### Requirement: Active participants join a live group call
`POST /calls/:id/join` with a strict body of only optional boolean `endActive` MUST, for an active participant of the group of a `RINGING` or `ACTIVE` call, create their participant row when missing, set it `JOINED` with `joinedAt` and a null `leftAt`, and return `200` with the call view and a media connection. A `RINGING` call MUST become `ACTIVE` with `answeredAt`. A `RINGING` participant MUST join as if they accepted.

#### Scenario: Rejoin after leaving
- **WHEN** Bora left Ada's active group call and sends join
- **THEN** Bora is `JOINED` again and receives a media connection

#### Scenario: Join after missing the ring
- **WHEN** Cem's ring timed out while the call went on and Cem sends join
- **THEN** Cem is `JOINED`

#### Scenario: Added during the call
- **WHEN** Deniz is added to the group during Ada's call and sends join
- **THEN** a participant row for Deniz is created with state `JOINED`

#### Scenario: Join while still ringing
- **WHEN** Deniz is added while Ada's call still rings with nobody answered, and Deniz sends join
- **THEN** Deniz is `JOINED` and the call is `ACTIVE`

#### Scenario: Body is rejected
- **WHEN** the join request includes a field other than `endActive`
- **THEN** the response is `422` with `VALIDATION_FAILED`

### Requirement: Join rejects calls the user cannot join
Join on a missing call, or by a user who is not an active participant of the call's group, MUST respond `404` with `CALL_NOT_FOUND`. Join on a private room call by one of its participants MUST respond `409` with `ROOM_KIND_INVALID`. Join on an `ENDED` call MUST respond `409` with `CALL_ENDED`. While calls are not configured, join MUST respond `409` with `CALLS_DISABLED`. Every rejected join MUST write and emit nothing.

#### Scenario: Former participant
- **WHEN** Deniz, who left the group, sends join for its live call
- **THEN** the response is `404` with `CALL_NOT_FOUND`

#### Scenario: Private call
- **WHEN** Bora sends join for a live call in his private room with Ada
- **THEN** the response is `409` with `ROOM_KIND_INVALID`

#### Scenario: Call is over
- **WHEN** Bora sends join after the group call ended
- **THEN** the response is `409` with `CALL_ENDED`

#### Scenario: Calls turned off
- **WHEN** calls are configured, `calls.enabled` is `false`, and Bora joins a live group call
- **THEN** Bora is `JOINED` and receives a media connection

### Requirement: Joining while busy requires ending the current call
When the joining user is `JOINED` in another live call, join without `endActive: true` MUST respond `409` with `CALL_BUSY`. With `endActive: true`, it MUST end the user's part in that other call as hang-up does and join in one transaction. A user already `JOINED` in the same call MUST get `409` with `CALL_BUSY` either way.

#### Scenario: Leave one group call for another
- **WHEN** Bora is in a call with Ada and joins Cem's group call with `endActive: true`
- **THEN** Bora is `LEFT` in the first call and `JOINED` in the group call, in the same commit

#### Scenario: Same call from a second device
- **WHEN** Bora is `JOINED` in a group call on his laptop and sends join for it from his phone
- **THEN** the response is `409` with `CALL_BUSY` and the laptop stays in the call

### Requirement: Declining a group call affects only the decliner
`POST /calls/:id/decline` by a `RINGING` participant of a live group call MUST set that participant `DECLINED` and keep the call going. When the call is still `RINGING` and no participant is left `RINGING`, the call MUST end with outcome `DECLINED` and every `JOINED` participant MUST become `LEFT`. Otherwise decline MUST respond `409` with `CALL_NOT_RINGING`.

#### Scenario: One of two declines
- **WHEN** Bora declines Ada's ringing group call while Cem is still ringing
- **THEN** Bora is `DECLINED` and the call is still `RINGING`

#### Scenario: Everyone declines
- **WHEN** Bora and then Cem decline Ada's ringing group call
- **THEN** the call is `ENDED` with outcome `DECLINED`

#### Scenario: Declining an answered call
- **WHEN** Bora answered Ada's group call and Cem declines while still ringing
- **THEN** Cem is `DECLINED` and the call stays `ACTIVE`

### Requirement: Leaving a group call affects only the leaver
`POST /calls/:id/hangup` by a `JOINED` participant of a group call MUST set that participant `LEFT` with `leftAt`. The call MUST continue while another participant is `JOINED`. When the last `JOINED` participant leaves, the call MUST end: a `RINGING` call with outcome `CANCELLED`, an `ACTIVE` call with outcome `COMPLETED`, and every `RINGING` participant MUST become `MISSED`. Hang-up on an ended call MUST return `200` and change nothing.

#### Scenario: One of three hangs up
- **WHEN** Ada, Bora and Cem are in an active group call and Bora hangs up
- **THEN** Bora is `LEFT` and the call stays `ACTIVE` for Ada and Cem

#### Scenario: Last one out
- **WHEN** Ada and Cem are the only `JOINED` participants and both hang up, one after the other
- **THEN** the call is `ENDED` with outcome `COMPLETED` after the second hang-up

#### Scenario: Caller cancels the ring
- **WHEN** Ada hangs up her group call before anyone answers
- **THEN** the call is `ENDED` with outcome `CANCELLED` and every ringing participant is `MISSED`

### Requirement: Concurrent changes to a group call keep it consistent
Transitions of one call MUST be applied one at a time. A live call MUST never remain without a `JOINED` participant after a committed transition, and an ended call MUST be ended exactly once.

#### Scenario: Last two leave together
- **WHEN** the last two `JOINED` participants hang up at the same moment
- **THEN** the call is `ENDED` exactly once and one `CALL` message is written

#### Scenario: Join races the last leave
- **WHEN** Bora joins at the same moment the last `JOINED` participant hangs up
- **THEN** either Bora is `JOINED` in a live call, or Bora receives `409` with `CALL_ENDED` and the call is `ENDED`

### Requirement: Ringing participants of an answered group call time out
For an `ACTIVE` group call whose `ringExpiresAt` has passed, every participant still `RINGING` MUST become `MISSED` no later than 5 seconds after `ringExpiresAt`, including after an API restart, and the call MUST continue. A `RINGING` group call MUST time out as a private call does.

#### Scenario: Cem never answers
- **WHEN** Bora answered Ada's group call and Cem has not answered 30 seconds after the start
- **THEN** within 5 seconds Cem is `MISSED` and the call is still `ACTIVE`

### Requirement: Leaving the media room leaves a group call
A verified `participant_left` for a `JOINED` participant of a group call MUST apply to that participant as hang-up does, only when it reports the media session of their current join. An event for an earlier session MUST change nothing. A verified `room_finished` for a live group call MUST set every `JOINED` participant `LEFT` and end the call as the last hang-up does.

#### Scenario: Tab closed
- **WHEN** Bora's browser closes during an active group call with Ada and Cem
- **THEN** Bora is `LEFT` and the call continues

#### Scenario: Late report of an earlier session
- **WHEN** Bora rejoins a group call and the media server then reports that Bora's previous session left
- **THEN** Bora stays `JOINED`

### Requirement: Leaving the group removes the user from its call
When an active participant leaves a group or is removed from it while the group has a live call, the same transaction MUST set their `JOINED` or `RINGING` participation `LEFT`, then apply the group call rules for a participant who stops being joined or ringing. After commit the API MUST disconnect them from the call's media room. Failing to reach the media server MUST NOT fail the group change.

#### Scenario: Removed during the call
- **WHEN** Ada removes Bora from the group while Bora is in its call
- **THEN** Bora is `LEFT`, Bora's media is disconnected, and the call continues for the others

#### Scenario: Last joined participant leaves the group
- **WHEN** Ada is the only `JOINED` participant of an active group call and leaves the group
- **THEN** the call is `ENDED` with outcome `COMPLETED`

#### Scenario: Ringing participant removed
- **WHEN** Cem is removed from the group while still ringing
- **THEN** Cem's participation is `LEFT` and Cem's incoming call card closes

### Requirement: The media server admits only joined participants of a group call
When a verified `participant_joined` reports a user in a group call's media room whose participation is not `JOINED`, or whose current join is not the reported session, the API MUST disconnect that user from the media room.

#### Scenario: Token reused after removal
- **WHEN** Bora is removed from the group and reconnects with the media token he still holds
- **THEN** the API disconnects Bora from the media room again

### Requirement: A group call reaches its group's active participants only
Group call events and live lists MUST reach every active participant of the call's group, whether or not they have a participant row, and MUST NOT reach former participants or other users. A user removed from the call because they left the group MUST receive one `call.updated` for that removal and none afterwards.

#### Scenario: Not rung, still informed
- **WHEN** Deniz is added to the group during Ada's call
- **THEN** Deniz receives `call.updated` for the next transition and `GET /calls/live` returns the call

#### Scenario: Former participant learns nothing
- **WHEN** Ada starts a call in a group that Deniz left
- **THEN** Deniz receives no `call.updated` and `GET /calls/live` does not return it to Deniz

### Requirement: A group ring sounds like a 1:1 ring
The incoming-call card for a group call MUST ring on every connection of a `RINGING` participant as for a private call. It MUST play the ringtone whether or not the user muted the group, and MUST be silent only while the user's availability is `DO_NOT_DISTURB`.

#### Scenario: Muted group
- **WHEN** Bora muted the group and Ada starts a call there
- **THEN** Bora's incoming-call card shows and the ringtone plays

### Requirement: Group calls are labeled with the group's name
For a group call, the incoming-call card MUST show the group's name together with the caller's label and avatar. The call view heading, the call bar, the directory banner, a waiting call in the call bar, and the ended state MUST show the group's name where a private call shows the other participant's label. The name MUST be the one the user sees for that group in the directory.

#### Scenario: Incoming group call
- **WHEN** Ada calls the group "Project Team" and Bora's card appears
- **THEN** the card shows "Project Team" and Ada's label and avatar

#### Scenario: Unnamed group
- **WHEN** Bora is in a call of an unnamed group with Ada and Cem
- **THEN** the call bar shows the group's derived name, as the directory shows it to Bora

### Requirement: Group call outcomes do not name one person
For a group call, the caller's ended state MUST read an active-locale "Nobody answered" for outcome `MISSED`, "Everyone declined" for `DECLINED`, and "Call ended" otherwise. It MUST NOT name a single participant.

#### Scenario: Nobody answers
- **WHEN** Ada's group call times out with nobody answering while she is on the call view
- **THEN** her view shows "Nobody answered" without a duration

### Requirement: The group room header offers Start or Join
While calls are enabled, an active participant's group room header MUST show a call control with an active-locale name: Start while the group has no live call, Join while it has one and the user is not `JOINED` in it. It MUST be disabled while the user is `JOINED` in any call or a start or join is in progress. Join MUST obtain the microphone first and, once the server accepts, open the call's view. A former participant's header MUST NOT show it.

#### Scenario: Join from the header
- **WHEN** Bora opens a group with a live call he is not in and activates Join
- **THEN** the panel asks for the microphone, sends join, and opens the call view

#### Scenario: Busy elsewhere
- **WHEN** Bora is in another call and opens a group with a live call
- **THEN** the Join control is disabled

#### Scenario: Left group
- **WHEN** Deniz opens a group Deniz left while it has a live call
- **THEN** no call control is shown

### Requirement: The directory marks groups with a live call
While a group has a live call, its row in the directory of every active participant MUST show a call mark with an active-locale accessible label. The mark MUST disappear when the call ends. A former participant's row MUST NOT show it.

#### Scenario: Call starts
- **WHEN** Ada starts a call in a group
- **THEN** Cem's directory row for that group shows the call mark

#### Scenario: Call ends
- **WHEN** the last joined participant leaves
- **THEN** the mark disappears from every participant's directory

### Requirement: The panel releases media it no longer may hold
When this tab holds media for a group call and the user's participation stops being `JOINED`, the tab MUST disconnect that media, stop any camera and screen capture, and show the call view's left state without hanging up again.

#### Scenario: Removed while in the call
- **WHEN** Bora is removed from the group while his tab holds the call
- **THEN** his tab disconnects from the call and stops his camera and screen share

### Requirement: Group call tiles form a grid
The call view MUST lay out the tiles of a group call as a grid that fits the view, paged when they do not all fit, with the current user first. Every shown tile MUST show that participant's speaking, muted and camera state while this tab holds the call's media.

#### Scenario: Five participants
- **WHEN** five participants are `JOINED` in a group call on a wide screen
- **THEN** the call view shows five tiles that wrap within the view without scrolling

#### Scenario: Another participant mutes
- **WHEN** Cem mutes himself in a group call with Ada and Bora
- **THEN** Cem's tile on Ada's view and on Bora's view shows muted

### Requirement: Group call text is localized
The group call control names, the directory call mark, the group labels on call surfaces, the group outcomes, the left and join states of the call view, and the `CALL_ENDED` message MUST be available in English and Turkish and follow the active locale.

#### Scenario: Turkish locale
- **WHEN** the panel locale is Turkish and Bora opens a group with a live call
- **THEN** the Join control and the directory call mark use Turkish
