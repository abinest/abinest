# realtime-room-events Spec Delta

## ADDED Requirements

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
