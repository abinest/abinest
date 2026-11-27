## ADDED Requirements

### Requirement: Group lifecycle refreshes personal directories after commit
After a group create, participant add, participant removal or leave, or rename commits, the system MUST emit `directory.changed` to every user who is a participant after the write and to every user removed by it. After a last leave deletes the group, it MUST emit `directory.changed` to that leaving user. A rejected or no-op write MUST NOT emit it.

#### Scenario: Create refreshes everyone
- **WHEN** Ada creates a group with Bora and Cem
- **THEN** Ada, Bora, and Cem each receive `directory.changed` after commit

#### Scenario: Removal refreshes the removed user
- **WHEN** Bora removes Cem from a group with Ada
- **THEN** Ada, Bora, and Cem each receive `directory.changed`

#### Scenario: Rejected add emits nothing
- **WHEN** an add is rejected with `ROOM_PARTICIPANT_EXISTS`
- **THEN** no `directory.changed` is emitted

### Requirement: Group messages refresh participant directories after commit
After every successful group message commit, including system messages, the system MUST emit `directory.changed` to every group participant before the `message.created` and personal unread fan-out for that message, so `directRooms` order follows activity.

#### Scenario: Group message reorders Direct
- **WHEN** Bora posts in a group that is below a private room in Ada's Direct list
- **THEN** Ada receives `directory.changed` and a directory reload lists that group first

### Requirement: Removed participant stops receiving room events
When a participant is removed from a group or leaves it, after commit the system MUST remove every connection of that user from that room's channel. That user MUST NOT receive later `message.created` or `message.updated` events for that room, and a later subscription attempt MUST be rejected with `ROOM_NOT_FOUND`.

#### Scenario: Removed user is unsubscribed
- **WHEN** Cem has the group open and Bora removes Cem
- **THEN** Cem's connections leave the room channel and do not receive Bora's next message

#### Scenario: Resubscribe is rejected
- **WHEN** Cem tries to subscribe to that group again after removal
- **THEN** the subscription is rejected with `ROOM_NOT_FOUND`
