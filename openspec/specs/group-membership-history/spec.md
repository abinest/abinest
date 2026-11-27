# group-membership-history Specification

## Purpose

Defines what a person keeps after leaving or being removed from a group: read-only history up to that moment, no later activity, a way to archive the group, and full access again after being added back.

## Requirements

### Requirement: Participant departure columns are persisted
The Prisma `RoomParticipant` model MUST gain nullable `leftAt` (`DateTime`), `leftSequence` (`Int`), and `nameAtLeave` (`String`) fields with no default, through a second create-only migration that is not hand-edited and has no backfill. All three MUST be null together or set together. They MUST only be set on `GROUP` rows. Existing rows MUST keep them null.

#### Scenario: Existing rows stay active
- **WHEN** the migration is applied to a database with participant rows
- **THEN** every row has null `leftAt`, `leftSequence`, and `nameAtLeave`

#### Scenario: Migration is create-only
- **WHEN** the departure columns are produced
- **THEN** they arrive in a new migration from the create-only script and the earlier migrations are unchanged

### Requirement: Participant means active participant
A `GROUP` row with null `leftAt` is an active participant; one with `leftAt` set is a former participant. Every rule about group participants MUST apply to active participants only unless it names former participants. This includes rosters, derived names, unread counting, personal and room events, mention validation and candidates, and `@everyone` expansion.

#### Scenario: Everyone skips former participants
- **WHEN** Ada posts `@everyone` in a group that Bora has left
- **THEN** Bora gets no mention row and no notification

#### Scenario: Former participant cannot be mentioned
- **WHEN** a participant posts a mention of a former participant
- **THEN** the message is rejected with `MENTION_INVALID`

#### Scenario: Derived name ignores former participants
- **WHEN** an active participant reads an unnamed group after Cem left it
- **THEN** Cem's label is absent from the derived name

### Requirement: Leaving keeps the participant row
Leaving or being removed MUST keep the row, set `leftAt` to the commit time, `leftSequence` and `lastReadSequence` to the sequence of that `PARTICIPANT_LEFT` or `PARTICIPANT_REMOVED` message, `nameAtLeave` to the display name that person saw at that moment, and `hiddenAt` to null, all in one transaction.

#### Scenario: Voluntary leave
- **WHEN** Bora leaves and the `PARTICIPANT_LEFT` message takes sequence 4
- **THEN** Bora's row remains with `leftSequence` 4 and a non-null `leftAt`

#### Scenario: Removal keeps history too
- **WHEN** Ada removes Bora
- **THEN** Bora's row remains with `leftSequence` equal to the `PARTICIPANT_REMOVED` sequence

#### Scenario: Unnamed group name is captured
- **WHEN** Bora leaves an unnamed group whose other participants are Ada and Cem
- **THEN** Bora's `nameAtLeave` is `Ada, Cem`

### Requirement: Former participant reads history up to leaving
A former participant MUST be able to read the room, list its messages, read one message, and download attachments only for messages whose sequence is at most `leftSequence`. A later message MUST be absent from lists, MUST give `404` `MESSAGE_NOT_FOUND` when read by id, and its attachments MUST give `404` `FILE_NOT_FOUND`. A person with no row MUST still receive `404` `ROOM_NOT_FOUND`.

#### Scenario: Own departure is the last message
- **WHEN** Bora lists a group with messages after Bora's departure
- **THEN** the newest item is the message recording Bora's departure

#### Scenario: Later message by id
- **WHEN** Bora reads a message posted after Bora left
- **THEN** the system responds with `404` and `MESSAGE_NOT_FOUND`

#### Scenario: Later attachment
- **WHEN** Bora requests an attachment of a message posted after Bora left
- **THEN** the system responds with `404` and `FILE_NOT_FOUND` and no bytes are sent

#### Scenario: Edit of an earlier message
- **WHEN** an earlier message is edited after Bora left and Bora reloads it
- **THEN** Bora sees its current content and received no live event for the edit

### Requirement: Former participant sees a frozen room view
For a former participant, room and directory payloads MUST use `nameAtLeave` as `name`, null `customName`, slug `group`, empty `participants`, `unreadCount` zero, `lastReadSequence` and any `lastMessageSequence` equal to `leftSequence`, any `updatedAt` equal to `leftAt`, and a non-null `leftAt`. Active participants and private rooms MUST have null `leftAt`.

#### Scenario: Later rename is not visible
- **WHEN** the group is renamed after Bora left
- **THEN** Bora's payloads still use `nameAtLeave` and slug `group`

#### Scenario: Later members are not visible
- **WHEN** Deniz is added after Bora left
- **THEN** Bora's payloads list no participants and the name does not mention Deniz

#### Scenario: Later activity changes nothing
- **WHEN** others post after Bora left
- **THEN** Bora's unread count stays zero and the group does not move in Bora's list

### Requirement: Former participant cannot write to the group
A former participant who posts a message, patches a message, renames the group, or adds or removes a participant MUST receive `409` `ROOM_LEFT` with nothing changed. Mention candidates, command candidates, room-scoped plugin routes, and live subscription MUST respond as for a room that is not found. `ROOM_LEFT` MUST be a stable `ErrorCode` with status `409`.

#### Scenario: Post after leaving
- **WHEN** Bora posts to a group Bora left
- **THEN** the system responds with `409` and `ROOM_LEFT` and the room sequence is unchanged

#### Scenario: Edit own earlier message
- **WHEN** Bora patches a message Bora posted before leaving
- **THEN** the system responds with `409` and `ROOM_LEFT` and the message is unchanged

#### Scenario: Mention candidates
- **WHEN** Bora requests mention candidates for that group
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

### Requirement: Former participant loads retained plugin cards
A card is retained when a message of that group with sequence at most `leftSequence` references it, under the rule that decides which embeds a message exposes. A former participant MUST be able to call `GET` `embed` routes for a retained card. Any other method on it MUST give `409` `ROOM_LEFT`. Every method on a card that is not retained MUST give `404` `ROOM_NOT_FOUND`. A rejected call MUST NOT run the plugin handler.

#### Scenario: Retained card loads
- **WHEN** Bora, who left the group, reads the state of a poll posted before leaving
- **THEN** the plugin handler runs and Bora receives its response

#### Scenario: Card posted after leaving
- **WHEN** Bora reads the state of a poll first posted after Bora left
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND` and the handler does not run

#### Scenario: Card created but not referenced before leaving
- **WHEN** a card was created before Bora left but only referenced by a later message
- **THEN** Bora receives `404` and `ROOM_NOT_FOUND`

#### Scenario: Voting after leaving
- **WHEN** Bora votes on a retained poll
- **THEN** the system responds with `409` and `ROOM_LEFT` and no vote is recorded

#### Scenario: Write to a later card does not confirm it
- **WHEN** Bora posts to a card that is not retained
- **THEN** the system responds with `404` and `ROOM_NOT_FOUND`

### Requirement: Plugin card data is not frozen
The host MUST NOT filter what a plugin returns for a retained card. The response MAY include activity after the departure, including votes cast later and the names of people added later. This is a deliberate exception to the frozen view.

#### Scenario: Later vote is visible
- **WHEN** others vote on a retained poll after Bora left and Bora loads it again
- **THEN** Bora receives the plugin's current data, and no live event was sent to Bora

### Requirement: Former participant personal actions
For a former participant, marking the room read MUST succeed without changing any stored value. Mute MUST keep working on the caller's own row. Neither MUST affect another participant.

#### Scenario: Mark read is a no-op
- **WHEN** Bora marks a left group read
- **THEN** the response is successful and Bora's row is unchanged

### Requirement: Adding a former participant restores access
Adding a former participant MUST reuse the row, clear `leftAt`, `leftSequence`, `nameAtLeave`, `hiddenAt`, and `mutedAt`, set `lastReadSequence` to the latest sequence before the `PARTICIPANT_ADDED` message, and give access to all messages, including those posted while away. It MUST NOT return `ROOM_PARTICIPANT_EXISTS`.

#### Scenario: Rejoin sees the gap
- **WHEN** Bora is added again after five messages were posted without Bora
- **THEN** Bora can read all five and Bora's unread count is 1

#### Scenario: Archived group returns
- **WHEN** Bora had archived the group and is added again
- **THEN** the group is no longer archived for Bora

### Requirement: Only left groups can be archived
Archive state MUST be the participant's `hiddenAt`. A former participant MUST be able to set and clear it through `PATCH /rooms/:id/hidden`. An active participant who sends `hidden` true for a group MUST receive `409` `ROOM_NOT_LEFT` with nothing changed; `hidden` false MUST be accepted. No operation MUST let a former participant delete their row. `ROOM_NOT_LEFT` MUST be a stable `ErrorCode` with status `409`.

#### Scenario: Archive and restore
- **WHEN** Bora archives a left group and later restores it
- **THEN** `hiddenAt` is set and then null, and no other participant is affected

#### Scenario: Active participant cannot hide
- **WHEN** an active participant sends `hidden` true for a group
- **THEN** the system responds with `409` and `ROOM_NOT_LEFT`
