# voice-calls Specification

## Purpose

Lets two participants of a private room hold a live voice call through a self-hosted media server. Defines how a call rings, is answered, ends and is recorded, without the call revealing the callee's presence. The call model is shaped so group calls can reuse it later.

## Requirements


### Requirement: Call enums exist in the schema
The Prisma schema MUST add enum `CallStatus` with exactly `RINGING`, `ACTIVE`, `ENDED`; enum `CallOutcome` with exactly `COMPLETED`, `MISSED`, `DECLINED`, `CANCELLED`; and enum `CallParticipantState` with exactly `RINGING`, `JOINED`, `LEFT`, `DECLINED`, `MISSED`.

#### Scenario: Enum values
- **WHEN** the schema is inspected after migration
- **THEN** the three enums exist with exactly the listed values

### Requirement: Call model stores one call in one room
The schema MUST add model `Call` mapped to `calls` with: `id` cuid; required `roomId` to `Room` with `onDelete: Cascade`; required `callerId` to `User` with `onDelete: Cascade`; required `status` `CallStatus` default `RINGING`; nullable `outcome` `CallOutcome`; nullable unique `liveRoomId`; required `ringExpiresAt`; nullable `answeredAt` and `endedAt`; `createdAt`; `updatedAt`.

#### Scenario: Deleting the room deletes its calls
- **WHEN** a room with calls is deleted
- **THEN** its `Call` rows and their participants are deleted

#### Scenario: Deleting the caller deletes their calls
- **WHEN** the user who started a call is deleted
- **THEN** that `Call` row is deleted

### Requirement: Call indexes support lookups and sweeps
`Call` MUST be indexed by `roomId`, by `callerId`, and by `(status, ringExpiresAt)`. `liveRoomId` MUST be unique and nullable. No other uniqueness constraint MUST be added to `Call`.

#### Scenario: Indexes exist
- **WHEN** the migration is inspected
- **THEN** it creates the `roomId`, `callerId` and `(status, ringExpiresAt)` indexes and a unique index on `liveRoomId`

### Requirement: CallParticipant model stores one user's state in a call
The schema MUST add model `CallParticipant` mapped to `call_participants` with: `id` cuid; required `callId` to `Call` with `onDelete: Cascade`; required `userId` to `User` with `onDelete: Cascade`; required `state` `CallParticipantState`; nullable unique `liveUserId`; nullable `joinedAt` and `leftAt`; `createdAt`; `updatedAt`. It MUST be unique on `(callId, userId)` and indexed by `userId`.

#### Scenario: One row per user per call
- **WHEN** a second participant row for the same user and call is inserted
- **THEN** the database rejects it

#### Scenario: Deleting a user removes their participant rows
- **WHEN** a user who took part in a call is deleted
- **THEN** their `CallParticipant` rows are deleted

### Requirement: Call schema arrives through one create-only migration
The `Call`, `CallParticipant`, enum and `Message.callId` changes MUST be produced by the API create-only migration script in one migration. The migration MUST NOT be hand-edited and MUST NOT contain a data backfill. Existing rows MUST be unaffected.

#### Scenario: Migration applies to existing data
- **WHEN** the migration is applied to a database with rooms and messages
- **THEN** no existing row changes and the new tables are empty

### Requirement: Live uniqueness columns hold one live call per room and one joined call per user
`Call.liveRoomId` MUST equal `roomId` while status is `RINGING` or `ACTIVE` and MUST be null once `ENDED`. `CallParticipant.liveUserId` MUST equal `userId` while state is `JOINED` on a live call and MUST be null otherwise. Every transition MUST keep these values consistent in the same transaction.

#### Scenario: Ended call frees the room
- **WHEN** a call ends
- **THEN** its `liveRoomId` is null and a new call can start in that room

#### Scenario: Concurrent starts in one room
- **WHEN** two API replicas start a call in the same room at the same time
- **THEN** at most one `RINGING` call is committed for that room

### Requirement: Calls need a complete LiveKit configuration and the calls setting
Calls are **configured** only when `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` are all non-empty. All three empty MUST mean not configured. Any other combination MUST fail boot naming the missing variables. `LIVEKIT_URL` MUST be a valid `http`, `https`, `ws` or `wss` URL. The API MUST NOT read `LIVEKIT_PUBLIC_URL`. Calls are **enabled** only when configured and `calls.enabled` is `true`.

#### Scenario: No LiveKit variables
- **WHEN** the API boots with none of the three variables set
- **THEN** it starts and calls are disabled

#### Scenario: Partial configuration
- **WHEN** the API boots with `LIVEKIT_URL` set and `LIVEKIT_API_SECRET` empty
- **THEN** boot fails naming the missing variables

#### Scenario: Leftover public URL
- **WHEN** the API boots with only `LIVEKIT_PUBLIC_URL` set
- **THEN** it starts and calls are disabled

#### Scenario: Setting cannot enable unconfigured calls
- **WHEN** no LiveKit variable is set and `calls.enabled` is `true`
- **THEN** calls are disabled

#### Scenario: Upgrade keeps calls on
- **WHEN** an instance with a complete LiveKit configuration and no `calls` row starts
- **THEN** calls are enabled

### Requirement: Call writes are rejected while calls are unavailable
When calls are not enabled, start MUST be rejected with `409` and `CALLS_DISABLED`, write nothing and emit nothing. When calls are not configured, accept, join, decline and hang-up MUST be rejected the same way, the webhook endpoint MUST respond `404`, and `GET /calls/live` MUST return an empty list.

#### Scenario: Start on a disabled instance
- **WHEN** a signed-in user starts a call while calls are disabled
- **THEN** the response is `409` with `CALLS_DISABLED` and no `Call` row exists

#### Scenario: Start after the switch
- **WHEN** LiveKit is configured, `calls.enabled` is `false`, and Ada starts a call
- **THEN** the response is `409` with `CALLS_DISABLED`, no `Call` row exists, and nobody is rung

#### Scenario: Switched back on
- **WHEN** an admin turns `calls.enabled` back on and Ada starts a call
- **THEN** the call starts without an API restart

#### Scenario: Hang-up without LiveKit
- **WHEN** calls are not configured and a user sends hang-up
- **THEN** the response is `409` with `CALLS_DISABLED`

#### Scenario: Join without LiveKit
- **WHEN** calls are not configured and a user sends join
- **THEN** the response is `409` with `CALLS_DISABLED`

### Requirement: Participant starts a call in a private room
`POST /rooms/:roomId/calls` with an empty strict body MUST, for a caller who can see that `PRIVATE` room, create a `RINGING` call with `ringExpiresAt` 30 seconds after creation, a `JOINED` participant for the caller and a `RINGING` participant for the other user. It MUST return `201` with the call view and a media connection.

#### Scenario: Ada calls Bora
- **WHEN** Ada starts a call in her private room with Bora
- **THEN** the call is `RINGING`, Ada is `JOINED`, Bora is `RINGING`, and Ada receives a media connection

#### Scenario: Body is rejected
- **WHEN** the start request includes any body field
- **THEN** the response is `422` with `VALIDATION_FAILED`

### Requirement: Start rejects rooms that cannot hold a call
A room the caller cannot see MUST produce `404` and `ROOM_NOT_FOUND`. A visible room whose kind is neither `PRIVATE` nor `GROUP` MUST produce `409` and `ROOM_KIND_INVALID`. A `PRIVATE` room with no other participant left, or a `GROUP` room with no other active participant, MUST produce `404` and `USER_NOT_FOUND`. All of them MUST write nothing.

#### Scenario: Workspace room
- **WHEN** a member starts a call in an `ANNOUNCEMENT` or `CHAT` room
- **THEN** the response is `409` with `ROOM_KIND_INVALID`

#### Scenario: Group room
- **WHEN** an active participant starts a call in a `GROUP` room with other active participants
- **THEN** the call starts

#### Scenario: Other participant was deleted
- **WHEN** Ada starts a call in a private room whose other participant's account was deleted
- **THEN** the response is `404` with `USER_NOT_FOUND` and no `Call` row exists

### Requirement: Start rejects a room that already has a live call
When the room already has a `RINGING` or `ACTIVE` call, start MUST be rejected with `409` and `CALL_IN_PROGRESS` and MUST write nothing.

#### Scenario: Both call each other at once
- **WHEN** Ada and Bora start a call in their shared room at the same moment
- **THEN** one start succeeds and the other receives `409` with `CALL_IN_PROGRESS`

### Requirement: Start rejects a caller who is already in a call
When the caller is `JOINED` in another live call, start MUST be rejected with `409` and `CALL_BUSY` and MUST write nothing.

#### Scenario: Calling from inside a call
- **WHEN** Ada is in an active call with Cem and starts a call to Bora
- **THEN** the response is `409` with `CALL_BUSY`

### Requirement: The callee's state never changes how a call starts or rings
Start and ringing MUST NOT read the callee's availability, presence occupancy, room mute, hidden state, or live calls. The callee's participant MUST stay `RINGING` until accept, decline, cancel or timeout. No response or event to the caller MUST differ because of the callee's state.

#### Scenario: Offline callee
- **WHEN** Ada calls Bora while Bora has no connection
- **THEN** Ada sees Bora `RINGING` until the call times out

#### Scenario: Invisible, DND, busy or muted callee
- **WHEN** Ada calls Bora while Bora is invisible, in do-not-disturb, in another call, or has muted the room
- **THEN** the call view Ada receives is identical to calling an available Bora

### Requirement: Call view describes a call
A call view MUST contain `id`, `roomId`, `roomKind`, `status`, `outcome` (or null), `callerId`, `ringExpiresAt`, `answeredAt`, `endedAt`, `createdAt`, `updatedAt`, and `participants`. `updatedAt` MUST advance with every committed transition of the call, including a change to one participant. Each participant MUST contain the public user (`id`, `email`, `name`, `avatarUpdatedAt`), `state`, `joinedAt` and `leftAt`. It MUST NOT contain availability, presence or media credentials.

#### Scenario: View has no presence
- **WHEN** a participant reads a call view
- **THEN** it contains no availability or presence field

#### Scenario: Room kind
- **WHEN** Ada starts a call in a group room
- **THEN** the call view's `roomKind` is `GROUP`

#### Scenario: A participant change advances the view
- **WHEN** Cem leaves an active group call that continues
- **THEN** the next call view has a later `updatedAt` than the one before Cem left

### Requirement: Media connection grants call audio and video in one call only
A media connection MUST contain only a token for room name `call_<callId>` with identity equal to the user id, and MUST NOT contain a media server address. The token MUST allow subscribing and publishing the microphone, camera video, screen share video and screen share audio, MUST NOT allow publishing data, MUST NOT grant room administration, and MUST expire within 10 minutes. Only start, accept and join MUST return one.

#### Scenario: Token scope
- **WHEN** Bora accepts a call
- **THEN** Bora's token names room `call_<callId>`, identity Bora's id, and publish rights for the microphone, camera, screen share and screen share audio only

#### Scenario: Camera allowed
- **WHEN** a client holding Ada's token publishes a camera track
- **THEN** the media server accepts the track

#### Scenario: No data
- **WHEN** a client holding Ada's token tries to publish data
- **THEN** the media server rejects it

#### Scenario: No address in the response
- **WHEN** Ada starts a call
- **THEN** the media connection has a `token` field and no other field

#### Scenario: Join returns a connection
- **WHEN** Bora joins a live group call
- **THEN** the response carries a media connection for that call

### Requirement: Participants receive call updates on their personal channel
After every committed call transition, every connection of every recipient MUST receive one `call.updated` event on the `/rooms` namespace containing the call view. A private room call's recipients are its participants; a group call's follow the group call visibility rule. Other users MUST NOT receive it. A rolled-back or rejected transition MUST emit nothing. Repeated events MUST be idempotent by call id and `updatedAt`.

#### Scenario: Both of Bora's tabs ring
- **WHEN** Ada calls Bora while Bora has two connections
- **THEN** both connections receive `call.updated` with Bora `RINGING`

#### Scenario: Third party learns nothing
- **WHEN** Ada calls Bora
- **THEN** Cem's connections receive no `call.updated` event

#### Scenario: Whole group is told
- **WHEN** Bora leaves an active group call with Ada, Cem and Deniz, where Deniz never joined
- **THEN** Ada, Bora, Cem and Deniz each receive `call.updated`

### Requirement: Caller reads their live calls
`GET /calls/live` MUST return the call views of every `RINGING` or `ACTIVE` call where the caller's participant state is `RINGING` or `JOINED`, and of every `RINGING` or `ACTIVE` call in a group where the caller is an active participant. A request without a valid session MUST be rejected with `401`.

#### Scenario: Late tab picks up a ringing call
- **WHEN** Bora opens the panel during the ringing window of Ada's call
- **THEN** `GET /calls/live` returns that call with Bora `RINGING`

#### Scenario: Group call the caller left
- **WHEN** Bora left an active group call and opens the panel on another device
- **THEN** `GET /calls/live` returns that call with Bora `LEFT`

### Requirement: The first accept wins
In a private room call, `POST /calls/:id/accept` MUST, for a `RINGING` participant of a `RINGING` call, atomically set the call `ACTIVE` with `answeredAt`, set that participant `JOINED` with `joinedAt`, and return the call view with a media connection. A losing concurrent accept, or an accept after the call left `RINGING`, MUST get `409` and `CALL_NOT_RINGING`. Group calls follow the group call answer rule instead.

#### Scenario: Two tabs accept
- **WHEN** Bora accepts from two connections at once
- **THEN** exactly one request receives a media connection and the other receives `409` with `CALL_NOT_RINGING`

#### Scenario: Accept after timeout
- **WHEN** Bora accepts a call that has already been missed
- **THEN** the response is `409` with `CALL_NOT_RINGING`

### Requirement: Call writes require participation
Accept, decline and hang-up on a call where the caller has no participant row MUST be rejected with `404` and `CALL_NOT_FOUND`. A missing call id MUST produce the same response.

#### Scenario: Stranger accepts
- **WHEN** Cem sends accept for Ada's call with Bora
- **THEN** the response is `404` with `CALL_NOT_FOUND`

### Requirement: Accept while busy requires ending the current call
When the accepting user is `JOINED` in another live call, accept without `endActive: true` MUST be rejected with `409` and `CALL_BUSY`. With `endActive: true`, it MUST end that other call as hang-up does and accept the new call in one transaction. The accept body MUST be strict with only optional boolean `endActive`.

#### Scenario: End and accept
- **WHEN** Bora is in a call with Cem and accepts Ada's call with `endActive: true`
- **THEN** the Cem call is `ENDED` with outcome `COMPLETED` and the Ada call is `ACTIVE` in the same commit

#### Scenario: Accept without ending
- **WHEN** Bora is in a call with Cem and accepts Ada's call without `endActive`
- **THEN** the response is `409` with `CALL_BUSY` and neither call changes

### Requirement: Callee declines a ringing call
In a private room call, `POST /calls/:id/decline` by a `RINGING` participant of a `RINGING` call MUST set that participant `DECLINED`, every `JOINED` participant `LEFT`, and the call `ENDED` with outcome `DECLINED`. Otherwise it MUST respond `409` and `CALL_NOT_RINGING`. Group calls follow the group call decline rule instead.

#### Scenario: Bora declines
- **WHEN** Bora declines Ada's ringing call
- **THEN** the call is `ENDED` with outcome `DECLINED` and Ada receives `call.updated` showing it

### Requirement: A joined participant hangs up
In a private room call, `POST /calls/:id/hangup` by a `JOINED` participant MUST end the call. A `RINGING` call MUST end `CANCELLED`, with `RINGING` participants set `MISSED`. An `ACTIVE` call MUST end `COMPLETED`. Every `JOINED` participant MUST become `LEFT` with `leftAt`. Hang-up on a call already `ENDED` MUST return `200` with its view and write and emit nothing. Group calls follow the group call leave rule instead.

#### Scenario: Ada cancels while ringing
- **WHEN** Ada hangs up before Bora answers
- **THEN** the call is `ENDED` with outcome `CANCELLED` and Bora is `MISSED`

#### Scenario: Either side ends an active call
- **WHEN** Bora hangs up an active call with Ada
- **THEN** the call is `ENDED` with outcome `COMPLETED` for both

#### Scenario: Hang-up by a ringing participant
- **WHEN** Bora, still `RINGING`, sends hang-up
- **THEN** the response is `409` with `CALL_NOT_JOINED`

### Requirement: Unanswered calls time out
A `RINGING` call whose `ringExpiresAt` has passed MUST end with outcome `MISSED` no later than 5 seconds after `ringExpiresAt`, including after an API restart. `RINGING` participants MUST become `MISSED` and `JOINED` participants `LEFT`. A timeout that loses a race with accept, decline or hang-up MUST change nothing.

#### Scenario: Nobody answers
- **WHEN** 30 seconds pass after Ada calls Bora with no answer
- **THEN** within 5 seconds the call is `ENDED` with outcome `MISSED`

#### Scenario: Accept races the timeout
- **WHEN** Bora's accept commits just before the timeout runs
- **THEN** the call stays `ACTIVE`

### Requirement: Media server webhooks are verified
`POST /calls/livekit/webhook` MUST be public, MUST NOT require CSRF, and MUST verify the LiveKit signature over the raw request body with the configured key and secret. An invalid or missing signature MUST produce `401` and change nothing. A valid event for an unknown room or participant MUST produce `200` and change nothing.

#### Scenario: Forged webhook
- **WHEN** a request without a valid LiveKit signature reaches the webhook
- **THEN** the response is `401` and no call changes

### Requirement: Leaving the media room ends a 1:1 call
In a private room call, a verified `participant_left` for a `JOINED` participant of a live call MUST end that call as if that participant hung up. A verified `room_finished` for a live private room call MUST end it the same way. Repeated events MUST change nothing after the first. Group calls follow the group media room rule instead.

#### Scenario: Tab closed during a call
- **WHEN** Bora's browser closes during an active call and LiveKit reports Bora left
- **THEN** the call is `ENDED` with outcome `COMPLETED` and Ada receives `call.updated`

#### Scenario: Caller leaves while ringing
- **WHEN** LiveKit reports Ada left while her call to Bora is still `RINGING`
- **THEN** the call is `ENDED` with outcome `CANCELLED`

### Requirement: Calls without a media room are ended
An `ACTIVE` call whose `call_<callId>` room no longer exists on the media server MUST end with outcome `COMPLETED` within 2 minutes of `answeredAt` or of the room's disappearance. When the media server cannot be reached, no call MUST be ended for that reason.

#### Scenario: Lost webhook
- **WHEN** an active call's media room closed and its webhook never arrived
- **THEN** the call is `ENDED` within 2 minutes

#### Scenario: Media server down
- **WHEN** the API cannot reach LiveKit
- **THEN** no active call is ended because its room could not be listed

### Requirement: Ending a call records it in the room
Every transition to `ENDED` MUST, in the same transaction, write one `CALL` system message in the call's room, recorded with the room's kind, with the caller as author and `callId` set, and clear `hiddenAt` for every active participant of that room. A former group participant's `hiddenAt` MUST NOT change. After commit the system MUST emit `directory.changed` to every active participant of the room, then the existing `message.created` and unread events.

#### Scenario: Hidden room appears with the missed call
- **WHEN** Ada calls Bora for the first time, Bora's side of the room is hidden, and the call is missed
- **THEN** Bora's directory shows the room with one unread `CALL` message

#### Scenario: One message per call
- **WHEN** a hang-up and a webhook both try to end the same call
- **THEN** exactly one `CALL` message exists for that call

#### Scenario: Archived left group stays archived
- **WHEN** Deniz left a group and archived it, and a call in that group ends
- **THEN** Deniz's `hiddenAt` for that group is unchanged and Deniz receives no `directory.changed`

### Requirement: A missed call notifies the callee
Each participant whose state becomes `MISSED` MUST get one notification of type `call.missed` through the existing notification service, whatever the call's outcome. Its `data` MUST include `callId`, `roomId`, `roomKind`, `roomName`, `callerId`, `callerName` (or null) and `callerEmail`. For a group call, `roomName` MUST be the group's name as that recipient sees it; for a private call it MUST be null. A participant who declined, joined or left MUST get none.

#### Scenario: Missed call
- **WHEN** Ada's call to Bora times out
- **THEN** Bora has one `call.missed` notification and Ada has none

#### Scenario: Declined call
- **WHEN** Bora declines Ada's call
- **THEN** no `call.missed` notification is created

#### Scenario: Missed ring in a completed group call
- **WHEN** Bora answers Ada's group call, Cem's ring times out, and the call later ends `COMPLETED`
- **THEN** Cem has one `call.missed` notification with `roomKind` `GROUP` and the group's name, and Ada and Bora have none

### Requirement: Private room header offers a call
When calls are enabled, a `PRIVATE` room's header MUST show a call control with an active-locale accessible name, disabled while the room has a live call or the user is in a call. Otherwise, and in `ANNOUNCEMENT` and `CHAT` rooms, it MUST be absent; `GROUP` rooms follow the group call header rule. The panel MUST take this from the public settings and re-read them after an admin saves the setting in it, when its window regains focus, and after a start fails with `CALLS_DISABLED`.

#### Scenario: Disabled instance
- **WHEN** calls are disabled
- **THEN** no call control is shown in any room header

#### Scenario: Stale control
- **WHEN** calls were turned off elsewhere and a user activates a still visible call control
- **THEN** the panel shows the translated `CALLS_DISABLED` message and the control disappears

#### Scenario: Return to the window
- **WHEN** calls were turned off elsewhere and the user returns to the panel window
- **THEN** the call control disappears

#### Scenario: Incoming and held calls stay usable
- **WHEN** calls are turned off while a call is ringing or live
- **THEN** the incoming-call card, call bar, banner and call view keep their controls

#### Scenario: Workspace room
- **WHEN** calls are enabled and a member opens a `CHAT` room
- **THEN** its header shows no call control

### Requirement: Caller sees one ringing state
While the user's outgoing call is `RINGING`, the panel MUST show an active-locale "Calling…" state. It MUST change only when the call leaves `RINGING`: to the in-call state on `ACTIVE`, or to an active-locale declined or no-answer message on `ENDED`. The call view MUST show these states for the call it shows; the directory banner and call bar MUST show them elsewhere. A `CALL_IN_PROGRESS` start response MUST show the existing live call.

#### Scenario: Offline callee
- **WHEN** Ada calls an offline Bora
- **THEN** Ada sees "Calling…" for 30 seconds and then the no-answer message

#### Scenario: Declined on another page
- **WHEN** Ada leaves the call view while her call rings and Bora declines
- **THEN** the call bar shows the declined message

### Requirement: Incoming call rings on every connection
While the user has a `RINGING` participation and no live call on that connection, every connection MUST show an incoming-call card on any authenticated route with the caller's label and avatar, Accept and Decline. It MUST play a ringtone unless the user's availability is `DO_NOT_DISTURB`, which shows it silently. It MUST close once the user's participation leaves `RINGING`.

#### Scenario: Accepted elsewhere
- **WHEN** Bora accepts on the laptop
- **THEN** the card on Bora's phone closes and its ringtone stops

#### Scenario: Do not disturb
- **WHEN** Bora is in do-not-disturb and Ada calls
- **THEN** the card shows without sound

### Requirement: The incoming call card does not block the page
The incoming-call card MUST float at the top trailing corner above page content and overlays. It MUST NOT dim or block the page, trap or take keyboard focus, or close on Escape or an outside click. Assistive technology MUST be told of the call and the caller when it appears. On narrow screens it MUST fit the viewport width.

#### Scenario: Typing while a call arrives
- **WHEN** Bora is typing a message and Ada calls
- **THEN** focus stays in the message field, Enter acts on the message, and Bora can keep typing

#### Scenario: Ignoring the card
- **WHEN** Bora keeps using the panel without answering
- **THEN** the card stays until the call stops ringing

### Requirement: Answering while on a call elsewhere ends it
When the user is `JOINED` in a live call for which this connection holds no media, the incoming-call card MUST say so and offer End & accept in place of Accept. End & accept MUST send accept with `endActive: true`. Decline MUST stay available and MUST NOT affect the other call.

#### Scenario: Phone rings during a laptop call
- **WHEN** Bora is talking on a laptop, Ada calls, and Bora chooses End & accept on the phone
- **THEN** the laptop's call ends and the phone joins Ada's call

#### Scenario: Decline from the other device
- **WHEN** Bora declines Ada's call on the phone during a laptop call
- **THEN** Ada's call is declined and the laptop call continues

### Requirement: Accept requests the microphone first
The panel MUST obtain microphone access before sending accept or start. When access is denied, it MUST NOT send the request, MUST show an active-locale error, and an incoming call MUST keep ringing.

#### Scenario: Microphone denied
- **WHEN** Bora denies microphone access while accepting
- **THEN** no accept request is sent and the call stays `RINGING`

### Requirement: An incoming call during a call waits in the call bar
When a connection holds a live call and the user gets a `RINGING` participation in another call, that connection MUST show it inside the call bar with Decline and End & accept, play a short tone instead of the ringtone, and be silent in `DO_NOT_DISTURB`. End & accept MUST send accept with `endActive: true`.

#### Scenario: End and accept
- **WHEN** Bora is talking to Cem and chooses End & accept for Ada's call
- **THEN** Bora leaves the Cem call and joins the Ada call without a second prompt

### Requirement: The call bar persists across routes
While a connection holds a live call, every authenticated route MUST show it with the other participant's label, "Calling…" or the time since `answeredAt`, mute, hang-up, and a visible muted state, all with active-locale names. Where the directory is always visible, its banner MUST carry this and the floating call bar MUST show only waiting callers and the end notice; elsewhere the call bar MUST carry it. On the held call's own call view, the view carries it: the call bar MUST NOT repeat the held call or its end notice, and MUST still show waiting callers. Activating the participant in the call bar MUST open the call view. Navigating MUST NOT interrupt audio.

#### Scenario: Navigating during a call
- **WHEN** Ada opens another room during an active call
- **THEN** the call stays visible and audio continues

#### Scenario: Wide screen shows the call once
- **WHEN** Ada is on a call with the directory always visible
- **THEN** the directory banner shows the call and no floating call bar is shown

#### Scenario: Second caller on a wide screen
- **WHEN** Cem calls Ada during that call
- **THEN** the floating call bar shows Cem with Decline and End & accept, without repeating the held call

#### Scenario: Narrow screen
- **WHEN** Ada is on a call and the directory is in a closed drawer
- **THEN** the call bar shows the call without covering the page's own header

#### Scenario: Narrow screen on the call view
- **WHEN** Ada is on her held call's view with the directory in a closed drawer
- **THEN** no call bar shows the held call

#### Scenario: Second caller on the call view
- **WHEN** Cem calls Ada while she is on her call's view
- **THEN** the call bar shows Cem with Decline and End & accept

#### Scenario: Return from the call bar
- **WHEN** Ada is on a narrow screen on another page and activates the participant in the call bar
- **THEN** the panel opens the call view and the call continues

### Requirement: The panel reconciles calls on reconnect
After a realtime connection is established or re-established, the panel MUST reload `GET /calls/live`. A `RINGING` participation MUST show the incoming-call UI. A `JOINED` participation for which this tab holds no media MUST NOT be hung up on that ground, because another tab or device may hold it.

#### Scenario: Second device during a call
- **WHEN** Ada is on a call on her laptop and opens the panel on her phone or in a second tab
- **THEN** that panel sends no hang-up and the call continues

#### Scenario: Reconnect with a ringing call
- **WHEN** Bora's connection is re-established while Ada's call still rings
- **THEN** the incoming-call UI is shown

### Requirement: Only the tab that unloaded during a call hangs it up
When a tab holding call media unloads, the panel MUST disconnect that media and record the call id in storage private to that tab. When the same tab next loads, or is restored, and that call is still live with the user `JOINED`, it MUST hang the call up. A tab that recorded nothing MUST NOT hang up on load.

#### Scenario: Reload during a call
- **WHEN** Ada reloads the tab that holds her active call
- **THEN** that tab hangs the call up, unless the media server's report ended it first, and both sides see it ended

#### Scenario: Reload of another tab
- **WHEN** Ada reloads a second tab that holds no call media
- **THEN** the call continues

#### Scenario: Retry after a failed reload
- **WHEN** the reloaded tab cannot reach the API at first
- **THEN** it hangs the call up after a later connection succeeds

### Requirement: Leaving the page during a call asks for confirmation
While a tab holds call media, reloading, closing or navigating that tab away from the panel MUST first trigger the browser's leave-page confirmation. Staying MUST leave the call and its audio untouched. A tab holding no call media MUST NOT ask. Navigating between panel routes MUST NOT ask.

#### Scenario: Reload is cancelled
- **WHEN** Ada presses reload during a call and chooses to stay
- **THEN** the call continues with audio

#### Scenario: Tab without the call
- **WHEN** Ada reloads a second tab that holds no call media
- **THEN** no confirmation is shown

### Requirement: The directory shows the held call above the account menu
While a tab holds a live call, the directory MUST show a call banner directly above the account menu. It MUST show the other participant's label, the "Calling…" state or the elapsed time, mute and hang-up controls, and MUST open the call view when the participant is activated. While the held call's own call view is shown, the banner MUST be absent. Without a held call it MUST be absent.

#### Scenario: Return to the call's room
- **WHEN** Ada is on another page during a call and activates the participant in the banner
- **THEN** the panel opens the call view instead of the room, and the call continues

#### Scenario: On the call view
- **WHEN** Ada is on her held call's view
- **THEN** the directory shows no call banner

#### Scenario: Call on another device
- **WHEN** Ada's call is held by another tab or device
- **THEN** this tab shows no call banner

### Requirement: Calls deploy behind an opt-in profile
`infra/docker/compose` MUST add a `livekit` service in profile `calls` using a pinned LiveKit server image and a committed `livekit.yaml`, publishing media TCP 7881 and UDP 7882. The `api` service MUST pass `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` defaulting to empty. The signaling port 7880 MUST NOT be published.

#### Scenario: Default start has no LiveKit
- **WHEN** a self-hoster starts compose without `--profile calls`
- **THEN** no LiveKit container runs and calls are disabled

#### Scenario: Calls without a second address
- **WHEN** a self-hoster starts compose with `--profile calls` and sets the three variables
- **THEN** calls connect through the application's address with no further proxy setting

### Requirement: Swarm publishes media ports on the host
`infra/docker/swarm` MUST add the `livekit` service with media TCP 7881 and UDP 7882 published in `mode: host` and a single replica, and MUST pass `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` to `api` defaulting to empty.

#### Scenario: Media ports bypass ingress
- **WHEN** the swarm stack is inspected
- **THEN** the LiveKit media ports use `mode: host`

### Requirement: Development compose runs LiveKit
`infra/docker/dev` MUST run a LiveKit server in development mode bound to localhost, and its header MUST list the matching `apps/api/.env` values for `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.

#### Scenario: Local call
- **WHEN** a developer starts the dev compose and sets the listed values
- **THEN** the API boots with calls enabled

### Requirement: The API proxies LiveKit signaling
While calls are configured, whatever `calls.enabled` holds, the API MUST forward HTTP requests and WebSocket upgrades for signaling paths under `/livekit/` to `LIVEKIT_URL`, without the `/livekit` prefix and with the query string unchanged. It MUST NOT require an abinest session or CSRF token, because LiveKit authorizes the join token. Nothing in a request MUST change the target server.

#### Scenario: Signaling socket
- **WHEN** a client opens a WebSocket on `/livekit/rtc/v1?access_token=t`
- **THEN** LiveKit receives an upgrade for `/rtc/v1?access_token=t` and messages pass in both directions

#### Scenario: Validation request
- **WHEN** a client requests `GET /livekit/rtc/v1/validate?access_token=t`
- **THEN** it receives the status and body LiveKit returns for `/rtc/v1/validate?access_token=t`

#### Scenario: LiveKit refuses the upgrade
- **WHEN** LiveKit answers a signaling upgrade with `401`
- **THEN** the client receives `401` and the connection is closed

#### Scenario: One side closes
- **WHEN** the client or LiveKit closes a signaling connection
- **THEN** the proxy closes the other side

#### Scenario: Reconnect after the switch
- **WHEN** calls are turned off during a call and that client opens a new signaling connection
- **THEN** it is forwarded to LiveKit

### Requirement: The signaling proxy reaches a secure or remote LiveKit
For a `https` or `wss` `LIVEKIT_URL` the proxy MUST connect with TLS, verify the certificate, and send the host of `LIVEKIT_URL` as both the server name and the `Host` header. A `http` or `ws` URL MUST be reached without TLS. A path in `LIVEKIT_URL` MUST prefix the forwarded path.

#### Scenario: Remote LiveKit behind a base path
- **WHEN** `LIVEKIT_URL` is `wss://media.example.com/lk` and a client requests `/livekit/rtc`
- **THEN** the proxy connects to `media.example.com` over TLS with that host name and requests `/lk/rtc`

### Requirement: Only signaling paths are forwarded
The proxy MUST forward only the path `/livekit/rtc` and paths below it made of segments of letters and digits, evaluated after dot segments are resolved. Every other request or upgrade under `/livekit` MUST be answered with `404` without contacting LiveKit. While calls are not configured, every such request MUST be answered with `404`.

#### Scenario: Server API stays private
- **WHEN** a client requests `/livekit/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Traversal out of the signaling path
- **WHEN** a client requests `/livekit/rtc/%2e%2e/twirp/livekit.RoomService/ListRooms`
- **THEN** the response is `404` and LiveKit receives nothing

#### Scenario: Calls disabled
- **WHEN** a client requests `/livekit/rtc/validate` on an instance without LiveKit
- **THEN** the response is `404`

### Requirement: The signaling proxy does not leak credentials
The proxy MUST NOT send the client's `Cookie` header to LiveKit and MUST NOT pass a `Set-Cookie` header from LiveKit to the client. The `Authorization` header MUST be forwarded unchanged. The API MUST NOT write a signaling request's query string or `Authorization` value to any log, including when forwarding fails.

#### Scenario: Signed-in caller
- **WHEN** a browser that holds the `sid` and `csrf` cookies opens a signaling connection
- **THEN** LiveKit receives neither cookie

#### Scenario: Failure is logged without the token
- **WHEN** forwarding `/livekit/rtc?access_token=secret` fails
- **THEN** no log line contains `secret`

### Requirement: An unreachable LiveKit fails only the signaling request
When LiveKit cannot be reached, or does not answer within 10 seconds, the proxy MUST answer the request or upgrade with `502` and close it. The API MUST keep serving all other requests and realtime connections. An established signaling connection MUST NOT be closed for being idle.

#### Scenario: LiveKit is down
- **WHEN** a signaling upgrade arrives while LiveKit is stopped
- **THEN** the client receives `502` and other API requests still succeed

#### Scenario: Quiet connection
- **WHEN** an established signaling connection carries no data for longer than 10 seconds
- **THEN** it stays open

### Requirement: The panel connects to media signaling on its own origin
The panel MUST connect a call's media to `/livekit` on the origin that served the page, using `wss` for a page served over `https` and `ws` for a page served over `http`.

#### Scenario: HTTPS installation
- **WHEN** Ada joins a call from `https://chat.example.com`
- **THEN** the panel connects to `wss://chat.example.com/livekit` with the token it received

### Requirement: Turning calls off leaves existing calls working
While calls are configured, turning `calls.enabled` off MUST NOT end or change any call. Accept (including `endActive`), decline, hang-up, `GET /calls/live`, `call.updated` events, verified webhooks, ring timeouts and the ending of calls without a media room MUST behave as while calls are enabled, also after an API restart with the setting off.

#### Scenario: Ringing call is accepted after the switch
- **WHEN** Ada's call to Bora is ringing, an admin turns calls off, and Bora accepts
- **THEN** the call is `ACTIVE` and Bora receives a media connection

#### Scenario: Live call is ended after the switch
- **WHEN** calls are turned off during an active call and Ada hangs up
- **THEN** the call is `ENDED` with outcome `COMPLETED`

#### Scenario: Reconcile after the switch
- **WHEN** calls are turned off during an active call and Ada's panel reconnects
- **THEN** `GET /calls/live` returns that call

#### Scenario: Restart while off
- **WHEN** the API restarts with calls turned off while a call is ringing
- **THEN** the call still ends as `MISSED` when it is not answered

#### Scenario: Lost webhook while off
- **WHEN** calls are turned off and an active call's media room closes without a webhook
- **THEN** the call is `ENDED` within 2 minutes
