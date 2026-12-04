# realtime-room-events Specification

## Purpose

Defines how an authenticated user subscribes live to the rooms they can see, and safely reconciles messages and read state after connection losses.

## Requirements

### Requirement: Authenticated caller opens a personal real-time connection
The panel MUST open a real-time connection only while it has a valid signed-in cookie session. The server MUST derive the caller identity from the `sid` cookie by loading the matching active `Session` row and MUST NOT accept a client-supplied user id, access token, or refresh token in the handshake payload as identity or authorization. An absent, invalid, revoked, or expired session cookie MUST NOT establish an authenticated connection. A successful connection MUST receive only events addressed to that caller until the caller subscribes to a visible room. The client MUST NOT send a token in script.

#### Scenario: Valid session connects
- **WHEN** a signed-in caller opens the real-time connection with a valid `sid` cookie
- **THEN** the connection is authenticated as that session's user and can receive that caller's personal events

#### Scenario: Client cannot select another identity
- **WHEN** a caller supplies another user's id or a token field while connecting
- **THEN** the server ignores that value for identity and MUST NOT deliver the other user's events

#### Scenario: Expired session is rejected
- **WHEN** a caller opens a connection with an expired, revoked, or missing `sid` cookie
- **THEN** the connection is rejected and no room or personal event is delivered

### Requirement: Caller subscribes only to a currently visible room
An authenticated caller MUST be able to subscribe to one room they can currently see. The server MUST evaluate the same current visibility rules used by the room read before accepting each subscription, except that a former group participant, who may read retained history, MUST be rejected. A caller who cannot see the room MUST receive a subscription rejection equivalent to `ROOM_NOT_FOUND` and MUST NOT receive that room's message payloads. A room channel membership MUST NOT itself grant access.

#### Scenario: Visible room subscription succeeds
- **WHEN** a project member subscribes to a workspace room visible to that member
- **THEN** the connection receives later message-created events for that room

#### Scenario: Hidden-by-authorization room subscription fails
- **WHEN** a signed-in caller subscribes to a room they cannot currently see
- **THEN** the subscription is rejected with `ROOM_NOT_FOUND` and later room events are not delivered

#### Scenario: Forged channel name grants nothing
- **WHEN** a caller sends a project, workspace, room, or user channel name they are not authorized to use
- **THEN** the server MUST NOT join that channel or disclose its events

#### Scenario: Former participant cannot subscribe
- **WHEN** a former group participant subscribes to that group
- **THEN** the subscription is rejected with `ROOM_NOT_FOUND`

### Requirement: Active room receives idempotent message-created events
After a message transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.created` event containing the created message, its room id, its room sequence, its root thread id when it is an announcement reply, and the root's resulting last activity time. When the created message is a `CHAT`, `PRIVATE`, or `GROUP` message, including one whose `parentId` is set, `threadId` MUST be null and `threadLastActivityAt` MUST be null. The created message in the event MUST include `replyTo` and `attachments` in the same shape as a list item. The event MUST contain a stable message id so clients can ignore a duplicate HTTP response or repeated event. The system MUST NOT emit the event for a transaction that rolls back.

#### Scenario: Another caller posts in the active room
- **WHEN** user B commits a message while user A has an authorized subscription to that room
- **THEN** user A receives a `message.created` event sufficient to append the message without fetching it again

#### Scenario: A chat quote is not a thread reply
- **WHEN** user B commits a `CHAT` message whose `parentId` is another message in that room
- **THEN** user A receives `message.created` with `threadId` null, `threadLastActivityAt` null, and `message.replyTo.id` equal to that parent

#### Scenario: Sender sees one copy
- **WHEN** the sender has already inserted the HTTP create response and later receives the event with the same message id
- **THEN** the panel keeps one copy of that message

#### Scenario: Failed write emits nothing
- **WHEN** message creation is rejected or its transaction rolls back
- **THEN** no `message.created` event is delivered

#### Scenario: Attachments ride on the created event
- **WHEN** user B commits a message with one attached PNG while user A is subscribed
- **THEN** user A's `message.created` payload includes that file in `message.attachments` and omits `storageKey`

### Requirement: Caller receives personal unread and read-state updates
When a committed message changes a visible room's unread count for a caller, that caller's authenticated connections MUST receive a personal `room.unread.updated` event containing the room id, authoritative unread count, latest message sequence, and `mentioned` as a boolean. `mentioned` MUST be true when that committed message's mention expansion includes that caller (a `USER` mention targeting that caller, or an `EVERYONE` mention in that room) and MUST be false otherwise. The author of a message MUST NOT gain unread count for their own message and MUST NOT receive this unread event because of that message. When one connection marks a room read, every authenticated connection for the same caller MUST receive a personal `room.read.updated` event with the resulting read sequence and unread count. `room.read.updated` MUST NOT include `mentioned`.

#### Scenario: Background room badge increments
- **WHEN** another user commits a message in a visible room that the caller has not read
- **THEN** each of the caller's connected clients receives the room's new authoritative unread count

#### Scenario: Own message does not increment
- **WHEN** the caller commits a message in a room they can see
- **THEN** the caller's unread count does not increase because of that message

#### Scenario: Read state reaches another device
- **WHEN** the caller marks a room read on one connected device
- **THEN** another connected device for that caller receives the resulting read sequence and unread count

#### Scenario: Direct mention sets mentioned
- **WHEN** Alice commits a message that mentions Bob and Bob is not the author
- **THEN** Bob's `room.unread.updated` has `mentioned` true

#### Scenario: Plain message clears mentioned
- **WHEN** Alice commits a message with no mention expansion that includes Bob
- **THEN** Bob's `room.unread.updated` has `mentioned` false

#### Scenario: Everyone mention sets mentioned
- **WHEN** Alice commits a message with `@everyone` in a room Bob participates in
- **THEN** Bob's `room.unread.updated` has `mentioned` true

### Requirement: Caller receives personal mute updates
When a committed mute write changes the caller's `RoomParticipant.mutedAt`, every authenticated connection for that caller MUST receive one personal `room.mute.updated` event containing the room id and `mutedAt` as an ISO timestamp or null. Other users MUST NOT receive that event. A rejected mute write MUST emit nothing. Events received more than once MUST remain idempotent by room id and `mutedAt`. Message create and hide writes MUST NOT emit `room.mute.updated`.

#### Scenario: Mute reaches another device
- **WHEN** the caller mutes a chat room on one connected device
- **THEN** another connected device for that caller receives `room.mute.updated` for that room with a non-null `mutedAt`

#### Scenario: Unmute reaches another device
- **WHEN** the caller unmutes that room
- **THEN** the other device receives `room.mute.updated` with `mutedAt` null

#### Scenario: Other users are not notified
- **WHEN** the caller mutes a group room
- **THEN** other participants do not receive `room.mute.updated` for that write

### Requirement: Active visible room advances its read cursor
After the newest received message is rendered, the panel MUST mark through that message's sequence only when the room route is active and the document is visible. Merely maintaining a background connection MUST NOT mark a room read. Repeated or out-of-order read acknowledgements MUST NOT move the stored cursor backwards.

#### Scenario: Foreground room is marked read
- **WHEN** a new message is rendered in the active room while the document is visible
- **THEN** the panel marks through that message's sequence and the badge reflects the server result

#### Scenario: Hidden tab keeps unread
- **WHEN** a new message arrives while the room route is open but the document is hidden
- **THEN** the panel does not mark that message read

#### Scenario: Stale acknowledgement cannot reopen unread
- **WHEN** a delayed client marks through a sequence lower than the caller's stored read sequence
- **THEN** the stored read sequence and unread count remain at the newer state

### Requirement: Reconnect reconciles authoritative state
After a real-time connection is newly established or re-established, the panel MUST reload the caller's directory before treating locally maintained unread counts as authoritative. It MUST re-subscribe the active room, and the server MUST repeat the current visibility check. Events received more than once during reconciliation MUST remain idempotent by message id and room sequence. Missed `message.created` events MUST remain recoverable through directory and message HTTP reads. Missed `message.updated` events MUST be recoverable through message HTTP reads of the open room so already-loaded rows show the stored `title`, `body`, and `editedAt`.

#### Scenario: Missed event is recovered
- **WHEN** a message is committed while the caller is disconnected
- **THEN** reconnect reloads the directory and shows the authoritative unread count

#### Scenario: Active room no longer visible after reconnect
- **WHEN** the caller reconnects while the active room is no longer visible under current membership or participant rules
- **THEN** reconnect refuses that room subscription with `ROOM_NOT_FOUND`

#### Scenario: Missed edit is recovered
- **WHEN** a message the caller already had on screen is content-patched while the caller is disconnected
- **THEN** reconnect's message HTTP read shows that row with the stored body and `editedAt`

### Requirement: Active room receives idempotent message-updated events
After a content-changing message patch transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.updated` event containing the updated message and its room id. The event MUST contain the same stable message id as create so clients replace the existing row in place and MUST NOT append a second copy. The event MUST include `editedAt`, the new `title` and `body`, and the stored `attachments`. The event MUST NOT include a new sequence, MUST NOT include a new `lastActivityAt` for an announcement root, MUST NOT change attachments, and MUST NOT be accompanied by `room.unread.updated` for that patch. The system MUST NOT emit `message.updated` for a transaction that rolls back or for a no-op identical patch. Events received more than once MUST remain idempotent by message id.

#### Scenario: Another caller sees the edit
- **WHEN** user B commits a content patch while user A has an authorized subscription to that room
- **THEN** user A receives a `message.updated` event sufficient to replace that message in place without fetching it again

#### Scenario: Sender sees one copy
- **WHEN** the sender has already applied the HTTP patch response and later receives the event with the same message id
- **THEN** the panel keeps one copy of that message with the patched body

#### Scenario: Failed or identical patch emits nothing
- **WHEN** a patch is rejected, rolls back, or does not change title or body
- **THEN** no `message.updated` event is delivered

#### Scenario: Edit does not increment unread
- **WHEN** a content patch commits in a room another caller is not viewing
- **THEN** that caller does not receive `room.unread.updated` because of that patch

#### Scenario: Edit keeps attachments
- **WHEN** user B patches the body of a message that has attachments
- **THEN** user A's `message.updated` payload has the same `attachments` as before the patch

### Requirement: A parent patch refreshes quote previews in cache
When a `message.updated` event replaces a visible message, the panel MUST also update `replyTo` on every already-loaded message in that room whose `parentId` equals the updated message id so the quote preview matches the new stored body and author. The panel MUST NOT append a second copy of the quoting message. The server MUST NOT emit a second event for those quoting messages. Missed parent patches MUST remain recoverable through message HTTP reads of the open room, which return live `replyTo`.

#### Scenario: Quote preview follows the parent edit
- **WHEN** user A has a quoting chat message on screen and user B patches that parent body
- **THEN** user A sees the quoting row's quote preview update to the new first line without a second copy of the quoting message

#### Scenario: Unrelated rows stay
- **WHEN** a `message.updated` event arrives for a message that no loaded row quotes
- **THEN** other rows' `replyTo` values stay unchanged

### Requirement: Private-room activation refreshes personal directories after commit
Private-room creation, visibility restoration, and message activity MUST refresh the affected personal directories only after their database transaction commits. When `PUT /rooms/private/:userId` creates a room, the system MUST emit `directory.changed` to the caller and MUST NOT emit it to the still-hidden target. When that operation clears the caller's existing `hiddenAt`, it MUST emit `directory.changed` to the caller. Reusing an already-visible room MUST NOT require a directory event.

After every successful private-message creation, the system MUST emit `directory.changed` to both private participants so a newly revealed room and the latest-activity order can refresh. These events MUST be emitted after commit and before the existing `message.created` and personal unread fan-out for that committed message. Existing room-channel and personal unread event payloads and recipients MUST otherwise remain unchanged. A transaction that rolls back MUST emit none of its private-room directory, message, or unread events. Reconnect recovery MUST remain snapshot-based: the directory and room message APIs are authoritative when an event was missed.

#### Scenario: New empty room refreshes only its initiator
- **WHEN** user A opens a new private room with user B
- **THEN** commit is followed by `directory.changed` for A while B receives no directory event for the hidden empty room

#### Scenario: Hidden participant deliberately opens the room
- **WHEN** B selects A and the existing private room is hidden for B
- **THEN** B's visibility restoration commits before `directory.changed` is emitted to B

#### Scenario: Existing visible room is reused
- **WHEN** the caller opens an existing private room whose caller participant is already visible
- **THEN** no visibility mutation or mandatory directory event occurs

#### Scenario: First message reveals and orders the room
- **WHEN** A posts the first message while the room is hidden for B
- **THEN** the message and visibility changes commit before both users receive `directory.changed`, followed by the existing message and unread fan-out

#### Scenario: Later private message updates latest-activity order
- **WHEN** both participant rows are already visible and a private message commits
- **THEN** both users receive `directory.changed` so their Direct sections can apply the new `Room.updatedAt` order

#### Scenario: Private message rolls back
- **WHEN** private-message creation or its visibility update rolls back
- **THEN** no `directory.changed`, `message.created`, or unread event for that attempted message is emitted

#### Scenario: Client reconnects after a missed private-room event
- **WHEN** a client reconnects after missing a directory or message event
- **THEN** refetching the directory and room messages restores the committed state without replay correctness depending on the missed event

### Requirement: Authenticated connection carries session occupancy
A successful real-time handshake MUST store the authenticated `userId` and `sessionId` on that connection and MUST count the connection toward that user's presence occupancy. The connection MUST join the existing personal user channel for that `userId`. The client MUST NOT send a user id, session id, or occupancy claim in script. Occupancy across API replicas MUST use the same adapter already required for room events when more than one API replica is running.

#### Scenario: Handshake binds the session
- **WHEN** a signed-in caller opens the real-time connection with a valid `sid` cookie
- **THEN** the connection is bound to that session id and counts toward that user's occupancy

#### Scenario: Client cannot claim occupancy
- **WHEN** a caller supplies another user's id while connecting
- **THEN** occupancy for the other user does not increase

### Requirement: Caller watches presence on the existing namespace
An authenticated connection on the existing `/rooms` real-time namespace MUST be able to replace its presence watch set and MUST receive presence snapshot and `presence.updated` events through the same event envelope used for room events. Room subscribe and unsubscribe behavior MUST remain unchanged. A caller MUST NOT receive another user's personal events by watching that user.

#### Scenario: Watch uses the rooms connection
- **WHEN** a signed-in caller who already has a room connection sends a presence watch list
- **THEN** the acknowledgement returns public statuses on that same connection

#### Scenario: Watching is not a personal-channel join
- **WHEN** a caller watches another user
- **THEN** that caller does not receive the other user's unread, read, or directory personal events

### Requirement: Group lifecycle refreshes personal directories after commit
After a group create, participant add, participant removal or leave, or rename commits, the system MUST emit `directory.changed` to every user who is an active participant after the write and to every user removed by it. A rejected or no-op write MUST NOT emit it. Later writes MUST NOT emit it to former participants.

#### Scenario: Create refreshes everyone
- **WHEN** Ada creates a group with Bora and Cem
- **THEN** Ada, Bora, and Cem each receive `directory.changed` after commit

#### Scenario: Removal refreshes the removed user
- **WHEN** Bora removes Cem from a group with Ada
- **THEN** Ada, Bora, and Cem each receive `directory.changed`

#### Scenario: Rejected add emits nothing
- **WHEN** an add is rejected with `ROOM_PARTICIPANT_EXISTS`
- **THEN** no `directory.changed` is emitted

#### Scenario: Former participant is left alone
- **WHEN** Ada renames a group after Cem was removed
- **THEN** Cem receives no event for that rename

### Requirement: Group messages refresh participant directories after commit
After every successful group message commit, including system messages, the system MUST emit `directory.changed` to every active group participant before the `message.created` and personal unread fan-out for that message, so `directRooms` order follows activity.

#### Scenario: Group message reorders Direct
- **WHEN** Bora posts in a group that is below a private room in Ada's Direct list
- **THEN** Ada receives `directory.changed` and a directory reload lists that group first

### Requirement: Removed participant stops receiving room events
When a participant is removed from a group or leaves it, after commit the system MUST remove every connection of that user from that room's channel. That user MUST NOT receive later `message.created`, `message.updated`, or personal unread events for that room, and a later subscription attempt MUST be rejected with `ROOM_NOT_FOUND`.

#### Scenario: Removed user is unsubscribed
- **WHEN** Cem has the group open and Bora removes Cem
- **THEN** Cem's connections leave the room channel and do not receive Bora's next message

#### Scenario: Resubscribe is rejected
- **WHEN** Cem tries to subscribe to that group again after removal
- **THEN** the subscription is rejected with `ROOM_NOT_FOUND`

### Requirement: Caller receives a personal event for each stored notification
When an in-app notification row is stored for a user, every authenticated connection of that user MUST receive one personal `notification.created` event. The event MUST carry `notificationType`, the stored notification's type, and MUST NOT carry its title, body or data. The event MUST be sent after the row is stored, even when handing its deliveries to the queue fails. Other users MUST NOT receive it.

#### Scenario: A missed call reaches every tab
- **WHEN** a `call.missed` notification is stored for Bob while Bob has two connected tabs
- **THEN** each tab receives `notification.created` with `notificationType` `call.missed`

#### Scenario: A mention carries its type
- **WHEN** a `message.mentioned` notification is stored for Bob
- **THEN** Bob's connections receive `notification.created` with `notificationType` `message.mentioned`

#### Scenario: Other users are not notified
- **WHEN** a notification is stored for Bob while Alice is connected
- **THEN** Alice's connections do not receive that `notification.created` event

#### Scenario: A queue failure still signals the stored row
- **WHEN** a notification row is stored for Bob and handing its deliveries to the queue fails
- **THEN** Bob's connections still receive `notification.created` for that row

#### Scenario: No content in the event
- **WHEN** Bob's connection receives `notification.created`
- **THEN** the event has no title, body or data of that notification

### Requirement: Caller receives a personal event when notifications become read
When marking one notification read sets its `readAt`, every authenticated connection of its owner MUST receive one personal `notification.read` event that carries `notificationType`, that notification's type. When marking all notifications read changes at least one row, every authenticated connection of the caller MUST receive one `notification.read` event without `notificationType`. A mark that changes no row, or that is rejected, MUST send nothing. Other users MUST NOT receive it.

#### Scenario: A single mark reaches another tab
- **WHEN** Bob marks his unread `message.mentioned` notification read in one tab while another tab is connected
- **THEN** both tabs receive `notification.read` with `notificationType` `message.mentioned`

#### Scenario: Mark all omits the type
- **WHEN** Bob marks all notifications read and at least one was unread
- **THEN** Bob's connections receive one `notification.read` event without `notificationType`

#### Scenario: An already read notification sends nothing
- **WHEN** Bob marks a notification read that already has `readAt`
- **THEN** no `notification.read` event is sent

#### Scenario: Mark all with nothing unread sends nothing
- **WHEN** Bob marks all notifications read and none was unread
- **THEN** no `notification.read` event is sent

#### Scenario: A rejected mark sends nothing
- **WHEN** Bob marks a notification id he does not own and receives `404`
- **THEN** no `notification.read` event is sent to Bob or to the owner

### Requirement: Reconnect refreshes the caller's notifications
After a real-time connection is newly established or re-established, the panel MUST request the caller's notification lists again, so notifications stored or marked read while the connection was down appear without a full page reload. Receiving a notification event more than once MUST NOT change what the panel shows beyond one refresh of those lists.

#### Scenario: A notification stored during a disconnect appears
- **WHEN** a notification is stored for the caller while their connection is down and the connection is then re-established
- **THEN** the panel's notification lists and badges include that notification

#### Scenario: A repeated event is harmless
- **WHEN** the panel receives the same `notification.created` event twice
- **THEN** the lists and badges show each stored notification once
