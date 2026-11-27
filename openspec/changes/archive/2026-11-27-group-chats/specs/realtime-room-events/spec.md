## MODIFIED Requirements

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

## ADDED Requirements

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
