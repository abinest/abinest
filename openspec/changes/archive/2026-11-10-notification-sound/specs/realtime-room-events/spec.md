# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
