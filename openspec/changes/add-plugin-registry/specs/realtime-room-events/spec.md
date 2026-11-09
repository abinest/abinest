# Spec Delta

## ADDED Requirements

### Requirement: Active room receives poll updated events
After a poll vote transaction commits, every currently authorized connection subscribed to that room MUST receive one `poll.updated` event containing the poll id, room id, options with id, label, position, and vote count, and MUST NOT include other callers' user ids. The event MUST contain a stable poll id so clients can replace the card in place. The created message's `message.created` payload MUST include `pluginId` and `pluginRef` in the same shape as a list item. The system MUST NOT emit `poll.updated` for a transaction that rolls back. A rejected vote MUST NOT emit it.

#### Scenario: Another caller votes
- **WHEN** user B commits a vote while user A has an authorized subscription to that room
- **THEN** user A receives `poll.updated` sufficient to refresh counts without fetching the poll again

#### Scenario: Failed vote emits nothing
- **WHEN** a vote is rejected or its transaction rolls back
- **THEN** no `poll.updated` event is delivered

#### Scenario: Poll create still uses message.created
- **WHEN** user B commits a poll while user A is subscribed
- **THEN** user A receives `message.created` whose message has `pluginId` `poll` and a non-null `pluginRef`
