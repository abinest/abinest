# Spec Delta

## ADDED Requirements

### Requirement: Active room receives idempotent message-updated events
After a content-changing message patch transaction commits, every currently authorized connection subscribed to that room MUST receive one `message.updated` event containing the updated message and its room id. The event MUST contain the same stable message id as create so clients replace the existing row in place and MUST NOT append a second copy. The event MUST include `editedAt` and the new `title` and `body`. The event MUST NOT include a new sequence, MUST NOT include a new `lastActivityAt` for an announcement root, and MUST NOT be accompanied by `room.unread.updated` for that patch. The system MUST NOT emit `message.updated` for a transaction that rolls back or for a no-op identical patch. Events received more than once MUST remain idempotent by message id.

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

## MODIFIED Requirements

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
