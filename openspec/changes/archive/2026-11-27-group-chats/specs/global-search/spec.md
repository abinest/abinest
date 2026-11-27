## ADDED Requirements

### Requirement: Former members search retained history only
For a group the caller has left, message and file results MUST include only messages whose sequence is at most the caller's `leftSequence`. Its room context MUST use `nameAtLeave`. In the rooms section that group MUST be matched against and returned with `nameAtLeave` only, even when that name was derived, and MUST NOT match a later stored name.

#### Scenario: Later message is not found
- **WHEN** Bora searches for text posted after Bora left the group
- **THEN** no message or file result from that text is returned

#### Scenario: Earlier message is found
- **WHEN** Bora searches for text posted before Bora left
- **THEN** that message is returned with `nameAtLeave` as its room name

#### Scenario: Later rename is not searchable
- **WHEN** the group is renamed after Bora left and Bora searches the new name
- **THEN** the group is not in Bora's room results

#### Scenario: Left group is found by its retained name
- **WHEN** Bora searches the `nameAtLeave` of a left group
- **THEN** that group is in the room results

### Requirement: System messages are excluded from search
The messages section MUST NOT return messages whose `kind` is `SYSTEM`, including a `GROUP_RENAMED` message whose body matches the query. File results MUST NOT be affected because system messages have no attachments.

#### Scenario: Rename body does not match
- **WHEN** a participant searches `Release` and the only match is a `GROUP_RENAMED` message with body `Release`
- **THEN** `messages.items` is empty

### Requirement: Search room context uses the group display name
When a message or file result belongs to a `GROUP` room whose stored name is null, its room context name MUST be that group's derived display name for the caller. The rooms section MUST match a group only by its stored name, so an unnamed group MUST NOT appear in `rooms.items`.

#### Scenario: Message in an unnamed group
- **WHEN** Ada searches and a matching message is in an unnamed group with Bora and Cem
- **THEN** that item's room name is `Bora, Cem`

#### Scenario: Unnamed group is not a room result
- **WHEN** Ada searches `Bora` and an unnamed group's derived name contains `Bora`
- **THEN** that group does not appear in `rooms.items`
