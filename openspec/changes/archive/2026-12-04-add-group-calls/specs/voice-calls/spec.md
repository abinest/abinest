# Spec Delta

## MODIFIED Requirements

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

### Requirement: Leaving the media room ends a 1:1 call
In a private room call, a verified `participant_left` for a `JOINED` participant of a live call MUST end that call as if that participant hung up. A verified `room_finished` for a live private room call MUST end it the same way. Repeated events MUST change nothing after the first. Group calls follow the group media room rule instead.

#### Scenario: Tab closed during a call
- **WHEN** Bora's browser closes during an active call and LiveKit reports Bora left
- **THEN** the call is `ENDED` with outcome `COMPLETED` and Ada receives `call.updated`

#### Scenario: Caller leaves while ringing
- **WHEN** LiveKit reports Ada left while her call to Bora is still `RINGING`
- **THEN** the call is `ENDED` with outcome `CANCELLED`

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
