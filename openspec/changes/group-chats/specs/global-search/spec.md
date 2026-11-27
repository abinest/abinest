## ADDED Requirements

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
